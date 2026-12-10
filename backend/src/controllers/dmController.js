import mongoose from 'mongoose';
import DirectMessage from '../models/DirectMessage.js';

// Snapchat-style expiry: nothing older than 24 hours is ever returned.
const EXPIRY_WINDOW_MS = 24 * 60 * 60 * 1000;
const notExpired = () => ({ $gt: new Date(Date.now() - EXPIRY_WINDOW_MS) });

export async function getDmConversations(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) return res.json([]);
    const me = req.user?.name;
    const messages = await DirectMessage.find({
      $or: [{ from: me }, { to: me }],
      createdAt: notExpired()
    })
      .sort({ createdAt: -1 })
      .limit(500)
      .lean();
    const conversations = new Map();
    for (const m of messages) {
      const peer = m.from === me ? m.to : m.from;
      if (!peer || conversations.has(peer)) continue;
      conversations.set(peer, { peer, lastMessage: m.text, lastFrom: m.from, lastAt: m.createdAt });
    }
    res.json([...conversations.values()]);
  } catch {
    res.status(500).json({ error: 'Could not load conversations' });
  }
}

export async function getDmThread(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) return res.json([]);
    const me = req.user?.name;
    const peer = req.params.username;
    const messages = await DirectMessage.find({
      $or: [{ from: me, to: peer }, { from: peer, to: me }],
      createdAt: notExpired()
    })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();
    res.json(messages);
  } catch {
    res.status(500).json({ error: 'Could not load messages' });
  }
}
