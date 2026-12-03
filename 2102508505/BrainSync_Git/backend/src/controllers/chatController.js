import { db } from '../config/db.js';

export async function getMessages(req, res, next) {
  try {
    const { groupId } = req.params;
    const messages = await db.collection('chat_messages').find({ group_id: groupId });
    const profiles = await db.collection('profiles').find();

    const enriched = messages
      .filter((m) => !m.is_deleted)
      .map((m) => {
        const sender = profiles.find((p) => p.id === m.sender_id);
        return {
          ...m,
          content: m.message,
          sender_name: sender?.full_name || 'Student',
          sender_avatar: sender?.avatar_url || null,
        };
      })
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    res.json({
      success: true,
      count: enriched.length,
      messages: enriched,
    });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(req, res, next) {
  try {
    const { groupId } = req.params;
    const message = req.body.message || req.body.content;
    const attachment_url = req.body.attachment_url || req.body.attachmentUrl;

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Message cannot be empty.' });
    }

    const newMsg = await db.collection('chat_messages').create({
      group_id: groupId,
      sender_id: req.user.id,
      message: message.trim(),
      attachment_url: attachment_url || null,
      is_deleted: false,
    });

    res.status(201).json({
      success: true,
      message: {
        ...newMsg,
        content: newMsg.message,
        sender_name: req.user.full_name,
        sender_avatar: req.user.avatar_url,
      },
    });
  } catch (err) {
    next(err);
  }
}
