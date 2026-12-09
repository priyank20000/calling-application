import mongoose from 'mongoose';
import Call from '../models/Call.js';

export async function getCallHistory(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) return res.json([]);
    const username = req.params.username;
    const calls = await Call.find({ $or: [{ caller: username }, { receiver: username }] })
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(calls);
  } catch {
    res.status(500).json({ error: 'Could not load call history' });
  }
}

export function getHealth(_req, res) {
  res.json({ ok: true, service: 'audio-calling-server' });
}
