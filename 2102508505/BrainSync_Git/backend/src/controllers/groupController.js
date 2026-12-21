import { db } from '../config/db.js';
import { dispatchWebhook } from '../services/webhookService.js';

function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export async function listGroups(req, res, next) {
  try {
    const { subject, search, my_groups } = req.query;
    let allGroups = await db.collection('groups').find();
    const memberships = await db.collection('group_members').find();

    allGroups = allGroups.filter((group) => {
      if (!group.is_private) return true;
      return Boolean(req.user && memberships.some((m) => m.group_id === group.id && m.user_id === req.user.id));
    });

    if (subject && subject !== 'all') {
      allGroups = allGroups.filter((g) => g.subject?.toLowerCase() === subject.toLowerCase());
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      allGroups = allGroups.filter(
        (g) =>
          g.name?.toLowerCase().includes(q) ||
          g.subject?.toLowerCase().includes(q) ||
          g.description?.toLowerCase().includes(q)
      );
    }

    if (my_groups === 'true' && req.user) {
      const userGroupIds = new Set(
        memberships.filter((m) => m.user_id === req.user.id).map((m) => m.group_id)
      );
      allGroups = allGroups.filter((g) => userGroupIds.has(g.id));
    }

    const enriched = allGroups.map((group) => {
      const { invite_code, ...publicGroup } = group;
      const groupMems = memberships.filter((m) => m.group_id === group.id);
      const isMember = req.user ? groupMems.some((m) => m.user_id === req.user.id) : false;
      const isCreator = req.user ? group.creator_id === req.user.id : false;
      return {
        ...publicGroup,
        member_count: groupMems.length,
        is_member: isMember,
        is_creator: isCreator,
      };
    });

    res.json({
      success: true,
      count: enriched.length,
      groups: enriched,
    });
  } catch (err) {
    next(err);
  }
}

export async function getGroupById(req, res, next) {
  try {
    const { id } = req.params;
    const group = await db.collection('groups').findById(id);
    if (!group) {
      return res.status(404).json({ success: false, error: 'Study group not found.' });
    }

    const memberships = await db.collection('group_members').find({ group_id: id });
    const isMember = req.user ? memberships.some((m) => m.user_id === req.user.id) : false;
    if (group.is_private && !isMember) {
      return res.status(403).json({ success: false, error: 'This is a private study circle. Join using its invite code to view its workspace.' });
    }
    const profiles = isMember ? await db.collection('profiles').find() : [];

    const membersWithProfiles = isMember ? memberships.map((m) => {
      const profile = profiles.find((p) => p.id === m.user_id);
      return {
        id: m.id,
        user_id: m.user_id,
        role: m.role,
        joined_at: m.joined_at,
        user: profile
          ? {
              id: profile.id,
              full_name: profile.full_name,
              avatar_url: profile.avatar_url,
              college: profile.college,
              branch: profile.branch,
              semester: profile.semester,
            }
          : null,
      };
    }) : [];

    const isCreator = req.user ? group.creator_id === req.user.id : false;

    const visibleGroup = isMember ? group : (({ invite_code, ...safeGroup }) => safeGroup)(group);
    res.json({
      success: true,
      group: {
        ...visibleGroup,
        member_count: memberships.length,
        is_member: isMember,
        is_creator: isCreator,
        members: membersWithProfiles,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createGroup(req, res, next) {
  try {
    const { name, subject, description } = req.body;
    const is_private = req.body.is_private ?? req.body.isPrivate ?? false;

    if (!name || !name.trim() || !subject || !subject.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Study group name and subject are required.',
      });
    }

    const inviteCode = generateInviteCode();
    const newGroup = await db.collection('groups').create({
      name: name.trim(),
      subject: subject.trim(),
      description: description?.trim() || '',
      is_private: Boolean(is_private),
      invite_code: inviteCode,
      creator_id: req.user.id,
      avatar_url: `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(name.trim())}`,
    });

    // Creator automatically becomes first group admin member
    await db.collection('group_members').create({
      group_id: newGroup.id,
      user_id: req.user.id,
      role: 'admin',
    });

    dispatchWebhook('group.created', {
      group_id: newGroup.id,
      name: newGroup.name,
      subject: newGroup.subject,
      creator_id: req.user.id,
      is_private: newGroup.is_private,
    });

    res.status(201).json({
      success: true,
      message: 'Study group created successfully!',
      group: {
        ...newGroup,
        member_count: 1,
        is_member: true,
        is_creator: true,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function joinGroupByCode(req, res, next) {
  try {
    const invite_code = req.body.invite_code || req.body.inviteCode;
    if (!invite_code || !invite_code.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a 6-character invite code.',
      });
    }

    const cleanCode = invite_code.trim().toUpperCase();
    const group = await db.collection('groups').findOne({ invite_code: cleanCode });

    if (!group) {
      return res.status(404).json({
        success: false,
        error: 'Invalid invite code. No matching study group found.',
      });
    }

    const existingMember = await db.collection('group_members').findOne({
      group_id: group.id,
      user_id: req.user.id,
    });

    if (existingMember) {
      return res.json({
        success: true,
        message: 'You are already a member of this study group.',
        group_id: group.id,
      });
    }

    await db.collection('group_members').create({
      group_id: group.id,
      user_id: req.user.id,
      role: 'member',
    });

    dispatchWebhook('member.joined', {
      group_id: group.id,
      user_id: req.user.id,
      group_name: group.name,
      join_method: 'invite_code',
    });

    res.status(201).json({
      success: true,
      message: `You have successfully joined "${group.name}"!`,
      group_id: group.id,
    });
  } catch (err) {
    next(err);
  }
}

export async function joinPublicGroup(req, res, next) {
  try {
    const { id } = req.params;
    const group = await db.collection('groups').findById(id);

    if (!group) {
      return res.status(404).json({ success: false, error: 'Study group not found.' });
    }

    if (group.is_private) {
      return res.status(403).json({
        success: false,
        error: 'This is a private study circle. Please use the 6-character invite code to join.',
      });
    }

    const existing = await db.collection('group_members').findOne({
      group_id: id,
      user_id: req.user.id,
    });

    if (existing) {
      return res.json({ success: true, message: 'Already an active member.', group_id: id });
    }

    await db.collection('group_members').create({
      group_id: id,
      user_id: req.user.id,
      role: 'member',
    });

    dispatchWebhook('member.joined', {
      group_id: id,
      user_id: req.user.id,
      group_name: group.name,
      join_method: 'public',
    });

    res.status(201).json({
      success: true,
      message: `Joined ${group.name}!`,
      group_id: id,
    });
  } catch (err) {
    next(err);
  }
}

export async function leaveGroup(req, res, next) {
  try {
    const { id } = req.params;
    const membership = await db.collection('group_members').findOne({
      group_id: id,
      user_id: req.user.id,
    });

    if (!membership) {
      return res.status(400).json({ success: false, error: 'You are not a member of this group.' });
    }

    await db.collection('group_members').delete(membership.id);

    res.json({
      success: true,
      message: 'Successfully left the study group.',
    });
  } catch (err) {
    next(err);
  }
}
