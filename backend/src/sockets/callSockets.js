import Call from '../models/Call.js';

const onlineUsers = new Map(); // username -> socket.id
const activeCalls = new Map(); // callId -> call metadata

function sendUsers(io) {
  io.emit('users:update', [...onlineUsers.keys()]);
}

async function saveCall(data) {
  try {
    await Call.create(data);
  } catch (err) {
    console.error('Call history save failed:', err.message);
  }
}

export function registerSocketHandlers(io) {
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
      sendUsers(io);
    });

    socket.on('call:request', ({ to, callId }) => {
      const targetSocket = onlineUsers.get(to);
      if (!currentUser || !targetSocket || to === currentUser) {
        socket.emit('call:unavailable', { reason: 'User is offline or unavailable.' });
        return;
      }
      if ([...activeCalls.values()].some((c) => c.caller === to || c.receiver === to)) {
        socket.emit('call:unavailable', { reason: 'User is busy.' });
        return;
      }
      activeCalls.set(callId, { callId, caller: currentUser, receiver: to, startedAt: null });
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
        caller: call.caller,
        receiver: call.receiver,
        status: 'completed',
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
        sendUsers(io);
      }
    });
  });
}
