import Call from '../models/Call.js';
import ChatMessage from '../models/ChatMessage.js';

const onlineUsers = new Map(); // username -> { socketId, device }
const rooms = new Map(); // callId -> room
const userRoom = new Map(); // username -> callId
const MAX_PARTICIPANTS = 5;

function sendUsers(io) {
  io.emit('users:update', [...onlineUsers.entries()].map(([n, info]) => ({ name: n, device: info.device })));
}

function emitToUser(io, username, event, payload) {
  const info = onlineUsers.get(username);
  if (info) io.to(info.socketId).emit(event, payload);
}

function emitToRoom(io, room, event, payload) {
  for (const p of room.participants) emitToUser(io, p, event, payload);
}

async function saveCall(room, status) {
  try {
    const others = room.participants.filter((p) => p !== room.host);
    await Call.create({
      callId: room.callId,
      caller: room.host,
      receiver: others.join(', ') || room.host,
      participants: room.participants,
      status,
      startedAt: room.startedAt ? new Date(room.startedAt) : undefined,
      endedAt: new Date(),
      durationSeconds: room.startedAt ? Math.max(0, Math.floor((Date.now() - room.startedAt) / 1000)) : 0
    });
  } catch (err) {
    console.error('Call history save failed:', err.message);
  }
}

// A participant leaves (or disconnects). Ends the room when fewer than 2 remain.
function leaveRoom(io, room, username) {
  const wasStarted = !!room.startedAt;
  room.participants = room.participants.filter((p) => p !== username);
  userRoom.delete(username);
  room.invitees.delete(username);

  if (room.participants.length === 0) {
    for (const invitee of room.invitees) emitToUser(io, invitee, 'call:cancelled', { callId: room.callId });
    rooms.delete(room.callId);
    saveCall(room, wasStarted ? 'completed' : 'missed');
    return;
  }

  if (!wasStarted) {
    emitToRoom(io, room, 'call:cancelled', { callId: room.callId });
    for (const invitee of room.invitees) emitToUser(io, invitee, 'call:cancelled', { callId: room.callId });
    rooms.delete(room.callId);
    saveCall(room, 'missed');
    return;
  }

  emitToRoom(io, room, 'call:peer-left', { callId: room.callId, participant: username, participants: [...room.participants] });
  if (room.participants.length === 1) {
    emitToUser(io, room.participants[0], 'call:ended', { callId: room.callId });
    userRoom.delete(room.participants[0]);
    rooms.delete(room.callId);
    saveCall(room, 'completed');
  }
}

export function registerSocketHandlers(io) {
  io.on('connection', (socket) => {
    let currentUser = null;

    socket.on('user:join', ({ name, device } = {}) => {
      const username = String(name || '').trim().slice(0, 24);
      if (!username) return;
      const previous = onlineUsers.get(username);
      if (previous && previous.socketId !== socket.id) io.to(previous.socketId).emit('session:replaced');
      currentUser = username;
      onlineUsers.set(username, {
        socketId: socket.id,
        device: ['mobile', 'tablet', 'desktop'].includes(device) ? device : 'desktop'
      });
      socket.emit('users:update', [...onlineUsers.entries()].map(([n, info]) => ({ name: n, device: info.device })));
      sendUsers(io);
    });

    socket.on('call:request', ({ to, callId } = {}) => {
      const caller = currentUser;
      if (!caller || !callId || to === caller) {
        socket.emit('call:unavailable', { reason: 'User is offline or unavailable.' });
        return;
      }
      if (!onlineUsers.has(to) || userRoom.has(caller) || userRoom.has(to)) {
        socket.emit('call:unavailable', { reason: 'User is offline or busy.' });
        return;
      }
      const room = { callId, host: caller, participants: [caller], invitees: new Set([to]), startedAt: null };
      rooms.set(callId, room);
      userRoom.set(caller, callId);
      emitToUser(io, to, 'call:incoming', { callId, from: caller });
      socket.emit('call:ringing', { callId, to });
    });

    socket.on('call:accept', ({ callId } = {}) => {
      const room = rooms.get(callId);
      if (!room || !currentUser || room.participants.includes(currentUser)) return;
      if (room.participants.length >= MAX_PARTICIPANTS) {
        socket.emit('call:unavailable', { reason: 'This call is full (5 participants).' });
        return;
      }
      room.invitees.delete(currentUser);
      room.participants.push(currentUser);
      userRoom.set(currentUser, callId);
      if (!room.startedAt) room.startedAt = Date.now();
      // Everyone (including the joiner) learns the new participant list.
      emitToRoom(io, room, 'call:peer-joined', { callId, participant: currentUser, participants: [...room.participants] });
    });

    socket.on('call:invite', ({ callId, to } = {}) => {
      const room = rooms.get(callId);
      if (!room || !currentUser || !room.participants.includes(currentUser)) return;
      if (!onlineUsers.has(to) || to === currentUser || userRoom.has(to)) {
        socket.emit('call:unavailable', { reason: `${to} is offline or busy.` });
        return;
      }
      if (room.participants.length >= MAX_PARTICIPANTS) {
        socket.emit('call:unavailable', { reason: 'This call is full (5 participants).' });
        return;
      }
      room.invitees.add(to);
      emitToUser(io, to, 'call:incoming', { callId, from: currentUser, group: true });
    });

    socket.on('call:reject', ({ callId } = {}) => {
      const room = rooms.get(callId);
      if (!room || !currentUser || room.participants.includes(currentUser)) return;
      room.invitees.delete(currentUser);
      if (!room.startedAt) {
        // Nobody has joined yet: the invite was declined, so end the ringing call.
        emitToRoom(io, room, 'call:rejected', { callId });
        for (const invitee of room.invitees) emitToUser(io, invitee, 'call:rejected', { callId });
        rooms.delete(room.callId);
        saveCall(room, 'rejected');
      } else {
        emitToRoom(io, room, 'call:invite-declined', { callId, from: currentUser });
      }
    });

    socket.on('call:end', ({ callId } = {}) => {
      const room = rooms.get(callId);
      if (!room || !currentUser || !room.participants.includes(currentUser)) return;
      leaveRoom(io, room, currentUser);
    });

    socket.on('chat:message', ({ callId, text } = {}) => {
      const room = rooms.get(callId);
      const clean = String(text || '').trim().slice(0, 500);
      if (!room || !currentUser || !clean || !room.participants.includes(currentUser)) return;
      const message = { callId, sender: currentUser, text: clean, createdAt: new Date().toISOString() };
      emitToRoom(io, room, 'chat:message', message);
      ChatMessage.create(message).catch((err) => console.error('Chat save failed:', err.message));
    });

    // WebRTC signaling: offer, answer and ICE candidates are relayed only.
    socket.on('webrtc:offer', ({ to, callId, offer }) => {
      if (!rooms.has(callId) || !roomIncludes(callId, currentUser)) return;
      emitToUser(io, to, 'webrtc:offer', { from: currentUser, callId, offer });
    });
    socket.on('webrtc:answer', ({ to, callId, answer }) => {
      if (!rooms.has(callId) || !roomIncludes(callId, currentUser)) return;
      emitToUser(io, to, 'webrtc:answer', { from: currentUser, callId, answer });
    });
    socket.on('webrtc:ice', ({ to, callId, candidate }) => {
      emitToUser(io, to, 'webrtc:ice', { from: currentUser, callId, candidate });
    });

    socket.on('disconnect', () => {
      if (currentUser && onlineUsers.get(currentUser)?.socketId === socket.id) {
        onlineUsers.delete(currentUser);
        const roomId = userRoom.get(currentUser);
        if (roomId) {
          const room = rooms.get(roomId);
          if (room) leaveRoom(io, room, currentUser);
        }
        sendUsers(io);
      }
    });
  });
}

function roomIncludes(callId, username) {
  const room = rooms.get(callId);
  return !!room && room.participants.includes(username);
}
