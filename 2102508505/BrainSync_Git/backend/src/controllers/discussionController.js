import { db } from '../config/db.js';
import { hasGroupMembership } from '../middlewares/groupAuth.js';
import { dispatchWebhook } from '../services/webhookService.js';

export async function listDiscussions(req, res, next) {
  try {
    const { groupId } = req.params;
    const threads = await db.collection('discussions').find({ group_id: groupId });
    const replies = await db.collection('discussion_replies').find();
    const profiles = await db.collection('profiles').find();

    const enriched = threads.map((t) => {
      const threadReplies = replies.filter((r) => r.discussion_id === t.id);
      const author = profiles.find((p) => p.id === t.author_id);
      return {
        ...t,
        reply_count: threadReplies.length,
        author_name: author?.full_name || 'Student',
        author_avatar: author?.avatar_url || null,
      };
    });

    enriched.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    res.json({ success: true, count: enriched.length, discussions: enriched });
  } catch (err) {
    next(err);
  }
}

export async function getDiscussionById(req, res, next) {
  try {
    const { id } = req.params;
    const thread = await db.collection('discussions').findById(id);
    if (!thread) {
      return res.status(404).json({ success: false, error: 'Discussion question not found.' });
    }
    if (!(await hasGroupMembership(req.user.id, thread.group_id))) return res.status(403).json({ success: false, error: 'You must be a member of this study group to access this discussion.' });

    const replies = await db.collection('discussion_replies').find({ discussion_id: id });
    const profiles = await db.collection('profiles').find();

    const author = profiles.find((p) => p.id === thread.author_id);
    const enrichedReplies = replies.map((r) => {
      const replyAuthor = profiles.find((p) => p.id === r.author_id);
      return {
        ...r,
        author_name: replyAuthor?.full_name || 'Student',
        author_avatar: replyAuthor?.avatar_url || null,
        is_accepted: thread.accepted_reply_id === r.id,
      };
    });

    enrichedReplies.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    res.json({
      success: true,
      discussion: {
        ...thread,
        author_name: author?.full_name || 'Student',
        author_avatar: author?.avatar_url || null,
        replies: enrichedReplies,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createDiscussion(req, res, next) {
  try {
    const { groupId } = req.params;
    const { title, content } = req.body;

    if (!title || !title.trim() || !content || !content.trim()) {
      return res.status(400).json({ success: false, error: 'Question title and details are required.' });
    }

    const thread = await db.collection('discussions').create({
      group_id: groupId,
      author_id: req.user.id,
      title: title.trim(),
      content: content.trim(),
      is_resolved: false,
      accepted_reply_id: null,
    });

    dispatchWebhook('discussion.created', {
      discussion_id: thread.id,
      group_id: groupId,
      title: thread.title,
      author_id: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: 'Question posted to study circle!',
      discussion: {
        ...thread,
        author_name: req.user.full_name,
        author_avatar: req.user.avatar_url,
        reply_count: 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function addReply(req, res, next) {
  try {
    const { id } = req.params; // discussion id
    const { content } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, error: 'Reply content cannot be empty.' });
    }

    const thread = await db.collection('discussions').findById(id);
    if (!thread) {
      return res.status(404).json({ success: false, error: 'Discussion not found.' });
    }
    if (!(await hasGroupMembership(req.user.id, thread.group_id))) return res.status(403).json({ success: false, error: 'You must be a member of this study group to access this discussion.' });

    const reply = await db.collection('discussion_replies').create({
      discussion_id: id,
      author_id: req.user.id,
      content: content.trim(),
    });

    res.status(201).json({
      success: true,
      message: 'Answer posted.',
      reply: {
        ...reply,
        author_name: req.user.full_name,
        author_avatar: req.user.avatar_url,
        is_accepted: false,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptReply(req, res, next) {
  try {
    const { id, replyId } = req.params;
    const thread = await db.collection('discussions').findById(id);
    if (!thread) {
      return res.status(404).json({ success: false, error: 'Discussion not found.' });
    }
    if (!(await hasGroupMembership(req.user.id, thread.group_id))) return res.status(403).json({ success: false, error: 'You must be a member of this study group to access this discussion.' });

    // Only the question author can mark the solution
    if (thread.author_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Only the question author can accept a solution.' });
    }

    const reply = await db.collection('discussion_replies').findById(replyId);
    if (!reply || reply.discussion_id !== id) {
      return res.status(404).json({ success: false, error: 'Reply not found in this discussion.' });
    }

    const updated = await db.collection('discussions').update(id, {
      is_resolved: true,
      accepted_reply_id: replyId,
    });

    res.json({
      success: true,
      message: 'Solution marked as accepted!',
      discussion: updated,
    });
  } catch (err) {
    next(err);
  }
}
