import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import Call from './models/Call.js';

const app = express();
const server = http.createServer(app);
const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:5173';
app.use(cors({ origin: allowedOrigin }));
app.use(express.json());

const io = new Server(server, { cors: { origin: allowedOrigin, methods: ['GET', 'POST'] } });
const onlineUsers = new Map(); // username -> socket.id
const activeCalls = new Map(); // callId -> call metadata

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'audio-calling-server' }));

app.get('/api/calls/:username', async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) return res.json([]);
    const username = req.params.username;
    const calls = await Call.find({ $or: [{ caller: username }, { receiver: username }] }).sort({ createdAt: -1 }).limit(50);
    res.json(calls);
  } catch { res.status(500).json({ error: 'Could not load call history' }); }
});

function sendUsers() {
  io.emit('users:update', [...onlineUsers.keys()]);
}
async function saveCall(data) {
  if (mongoose.connection.readyState !== 1) return;
  try { await Call.create(data); } catch (err) { console.error('Call history save failed:', err.message); }
}

io.on('connection', (socket) => {
  let currentUser = null;

  socket.on('user:join', (rawName) => {
    const username = String(rawName || '').trim().slice(0, 24);
    if (!username) return;
    // One active socket per username in this starter project.
    const previous = onlineUsers.get(username);
    if (previous && previous !== socket.id) io.to(previous).emit('session:replaced');
    currentUser = username;
    onlineUsers.set(username, socket.id);
    socket.emit('users:update', [...onlineUsers.keys()]);
    sendUsers();
  });

  socket.on('call:request', ({ to, callId }) => {
    const targetSocket = onlineUsers.get(to);
    if (!currentUser || !targetSocket || to === currentUser) {
      socket.emit('call:unavailable', { reason: 'User is offline or unavailable.' });
      return;
    }
    if ([...activeCalls.values()].some(c => c.caller === to || c.receiver === to)) {
      socket.emit('call:unavailable', { reason: 'User is busy.' });
      return;
    }
    const call = { callId, caller: currentUser, receiver: to, startedAt: null };
    activeCalls.set(callId, call);
    io.to(targetSocket).emit('call:incoming', { callId, from: currentUser });
    socket.emit('call:ringing', { callId, to });
  });

  socket.on('call:accept', ({ callId }) => {
    const call = activeCalls.get(callId);
    if (!call || call.receiver !== currentUser) return;
    call.startedAt = Date.now();
    io.to(onlineUsers.get(call.caller) || '').emit('call:accepted', { callId });
  });

  socket.on('call:reject', ({ callId }) => {
    const call = activeCalls.get(callId);
    if (!call || call.receiver !== currentUser) return;
    io.to(onlineUsers.get(call.caller) || '').emit('call:rejected', { callId });
    activeCalls.delete(callId);
    saveCall({ caller: call.caller, receiver: call.receiver, status: 'rejected' });
  });

  socket.on('call:cancel', ({ callId }) => {
    const call = activeCalls.get(callId);
    if (!call || call.caller !== currentUser) return;
    io.to(onlineUsers.get(call.receiver) || '').emit('call:cancelled', { callId });
    activeCalls.delete(callId);
    saveCall({ caller: call.caller, receiver: call.receiver, status: 'missed' });
  });

  socket.on('call:end', ({ callId }) => {
    const call = activeCalls.get(callId);
    if (!call || ![call.caller, call.receiver].includes(currentUser)) return;
    const other = call.caller === currentUser ? call.receiver : call.caller;
    io.to(onlineUsers.get(other) || '').emit('call:ended', { callId });
    activeCalls.delete(callId);
    const endedAt = Date.now();
    saveCall({
      caller: call.caller, receiver: call.receiver, status: 'completed',
      startedAt: call.startedAt ? new Date(call.startedAt) : undefined,
      endedAt: new Date(endedAt),
      durationSeconds: call.startedAt ? Math.max(0, Math.floor((endedAt - call.startedAt) / 1000)) : 0
    });
  });

  // WebRTC signaling: offer, answer and ICE candidates are relayed only.
  socket.on('webrtc:offer', ({ to, callId, offer }) => {
    const id = onlineUsers.get(to);
    if (id) io.to(id).emit('webrtc:offer', { from: currentUser, callId, offer });
  });
  socket.on('webrtc:answer', ({ to, callId, answer }) => {
    const id = onlineUsers.get(to);
    if (id) io.to(id).emit('webrtc:answer', { from: currentUser, callId, answer });
  });
  socket.on('webrtc:ice', ({ to, callId, candidate }) => {
    const id = onlineUsers.get(to);
    if (id) io.to(id).emit('webrtc:ice', { from: currentUser, callId, candidate });
  });

  socket.on('disconnect', () => {
    if (currentUser && onlineUsers.get(currentUser) === socket.id) {
      onlineUsers.delete(currentUser);
      for (const [callId, call] of activeCalls) {
        if (call.caller === currentUser || call.receiver === currentUser) {
          const other = call.caller === currentUser ? call.receiver : call.caller;
          io.to(onlineUsers.get(other) || '').emit('call:ended', { callId });
          activeCalls.delete(callId);
        }
      }
      sendUsers();
    }
  });
});

const PORT = process.env.PORT || 5000;
if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => console.log('MongoDB connected'))
    .catch(err => console.warn('MongoDB unavailable; call history will not persist:', err.message));
}
server.listen(PORT, () => console.log(`Audio calling server running at http://localhost:${PORT}`));
