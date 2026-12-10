import mongoose from 'mongoose';
import Call from '../models/Call.js';
import ChatMessage from '../models/ChatMessage.js';

// Snapchat-style expiry: nothing older than 24 hours is ever returned.
const EXPIRY_WINDOW_MS = 24 * 60 * 60 * 1000;
const notExpired = () => ({ $gt: new Date(Date.now() - EXPIRY_WINDOW_MS) });

export async function getCallHistory(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) return res.json([]);
    const username = req.params.username;
    const calls = await Call.find({
      $or: [{ caller: username }, { receiver: username }, { participants: username }],
      createdAt: notExpired()
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json(calls);
  } catch {
    res.status(500).json({ error: 'Could not load call history' });
  }
}

export async function getCallChat(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) return res.json([]);
    const messages = await ChatMessage.find({
      callId: req.params.callId,
      createdAt: notExpired()
    })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();
    res.json(messages);
  } catch {
    res.status(500).json({ error: 'Could not load chat' });
  }
}

export function getHealth(_req, res) {
  res.json({ ok: true, service: 'audio-calling-server' });
}
