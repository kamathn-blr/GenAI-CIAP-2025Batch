import { db } from '../config/db.js';
import { hasGroupMembership } from '../middlewares/groupAuth.js';
import { dispatchWebhook } from '../services/webhookService.js';

export async function listSessions(req, res, next) {
  try {
    const { groupId } = req.query;
    const filter = groupId ? { group_id: groupId } : {};
    let sessions = await db.collection('study_sessions').find(filter);
    const groups = await db.collection('groups').find();
    const memberships = req.user ? await db.collection('group_members').find({ user_id: req.user.id }) : [];
    const visibleGroupIds = new Set(memberships.map((membership) => membership.group_id));
    if (groupId) {
      const requestedGroup = groups.find((group) => group.id === groupId);
      if (!requestedGroup) return res.status(404).json({ success: false, error: 'Study group not found.' });
      if (!visibleGroupIds.has(groupId)) return res.status(403).json({ success: false, error: 'You must be a group member to view its study sessions.' });
    } else {
      sessions = sessions.filter((session) => visibleGroupIds.has(session.group_id));
    }
    const rsvps = await db.collection('session_rsvps').find();
    const profiles = await db.collection('profiles').find();

    const enriched = sessions.map((s) => {
      const sessionRsvps = rsvps.filter((r) => r.session_id === s.id);
      const userRsvp = req.user ? sessionRsvps.find((r) => r.user_id === req.user.id) : null;
      const creator = profiles.find((p) => p.id === s.creator_id);
      const group = groups.find((g) => g.id === s.group_id);
      return {
        ...s,
        group_name: group?.name || 'Study Circle',
        creator_name: creator?.full_name || 'Study Circle Member',
        going_count: sessionRsvps.filter((r) => r.status === 'going').length,
        interested_count: sessionRsvps.filter((r) => r.status === 'interested').length,
        user_rsvp: userRsvp?.status || null,
      };
    });

    enriched.sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start));

    res.json({ success: true, count: enriched.length, sessions: enriched });
  } catch (err) {
    next(err);
  }
}

export async function createSession(req, res, next) {
  try {
    const group_id = req.body.group_id || req.body.groupId;
    const title = req.body.title;
    const description = req.body.description;
    const scheduled_start = req.body.scheduled_start || req.body.scheduledAt;
    const duration_minutes = req.body.duration_minutes || req.body.durationMinutes;
    const meeting_link = req.body.meeting_link || req.body.meetingUrl;

    if (!group_id || !title || !scheduled_start) {
      return res.status(400).json({
        success: false,
        error: 'Group ID, session title, and scheduled start time are required.',
      });
    }

    if (!(await hasGroupMembership(req.user.id, group_id))) {
      return res.status(403).json({ success: false, error: 'You must be a group member to schedule a study session.' });
    }

    const newSession = await db.collection('study_sessions').create({
      group_id,
      creator_id: req.user.id,
      title: title.trim(),
      description: description?.trim() || '',
      scheduled_start,
      duration_minutes: parseInt(duration_minutes, 10) || 60,
      meeting_link: meeting_link?.trim() || 'https://meet.google.com/new',
      status: 'upcoming',
    });

    // Auto RSVP creator as going
    await db.collection('session_rsvps').create({
      session_id: newSession.id,
      user_id: req.user.id,
      status: 'going',
    });

    dispatchWebhook('session.scheduled', {
      session_id: newSession.id,
      group_id,
      title: newSession.title,
      scheduled_start,
      creator_id: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: 'Collaborative study session scheduled!',
      session: {
        ...newSession,
        creator_name: req.user.full_name,
        going_count: 1,
        interested_count: 0,
        user_rsvp: 'going',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function rsvpSession(req, res, next) {
  try {
    const { id } = req.params;
    const { status = 'going' } = req.body;

    const session = await db.collection('study_sessions').findById(id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Study session not found.' });
    }

    if (!(await hasGroupMembership(req.user.id, session.group_id))) {
      return res.status(403).json({ success: false, error: 'You must be a group member to RSVP to this study session.' });
    }

    if (!['going', 'interested'].includes(status)) {
      return res.status(400).json({ success: false, error: 'RSVP status must be going or interested.' });
    }

    const existing = await db.collection('session_rsvps').findOne({
      session_id: id,
      user_id: req.user.id,
    });

    if (existing) {
      if (existing.status === status) {
        await db.collection('session_rsvps').delete(existing.id);
        return res.json({ success: true, message: 'RSVP removed.', status: null });
      }
      await db.collection('session_rsvps').update(existing.id, { status });
    } else {
      await db.collection('session_rsvps').create({
        session_id: id,
        user_id: req.user.id,
        status,
      });
    }

    res.json({
      success: true,
      message: `RSVP updated to ${status}.`,
      status,
      rsvp: { status },
    });
  } catch (err) {
    next(err);
  }
}
