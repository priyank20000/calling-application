import Call from '../models/Call.js';
import ChatMessage from '../models/ChatMessage.js';

const MAX_PARTICIPANTS = 5;
const RING_TIMEOUT_MS = 60_000;
const DEVICES = new Set(['mobile', 'tablet', 'desktop']);
const NAME_MAX = 24;
const CHAT_MAX = 500;

// Socket identity comes from the client's `user:join` event because the
// frontend does not perform a Socket.IO auth handshake; it is sanitized here.

/* ---------------- persistence (fire-and-forget, never blocks signaling) ---------------- */

async function saveCallRecord(room, status) {
  try {
    await Call.create({
      callId: room.callId,
      caller: room.host,
      receiver: room.otherParticipants.join(', ') || room.host,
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

function saveChatMessage(message) {
  ChatMessage.create(message).catch((err) => console.error('Chat save failed:', err.message));
}

/* ---------------- presence: online users, O(1) name<->socket lookups ---------------- */

class Presence {
  #byName = new Map();   // username -> { socketId, device }
  #bySocket = new Map(); // socketId -> username
  #cachedList = null;

  // Registers a session; returns the previous socket id to replace, or null.
  join(name, socketId, device) {
    const previous = this.#byName.get(name);
    const replacedSocketId = previous && previous.socketId !== socketId ? previous.socketId : null;
    this.#byName.set(name, { socketId, device });
    this.#bySocket.set(socketId, name);
    this.#cachedList = null;
    return replacedSocketId;
  }

  // Returns the username when this socket owned the live session, else null
  // (a stale socket from a replaced session must not tear down call state).
  removeBySocket(socketId) {
    const name = this.#bySocket.get(socketId);
    if (name === undefined) return null;
    this.#bySocket.delete(socketId);
    const entry = this.#byName.get(name);
    if (!entry || entry.socketId !== socketId) return null;
    this.#byName.delete(name);
    this.#cachedList = null;
    return name;
  }

  isOnline(name) { return this.#byName.has(name); }
  socketIdOf(name) { return this.#byName.get(name)?.socketId ?? null; }

  get list() {
    if (!this.#cachedList) {
      this.#cachedList = [...this.#byName].map(([name, info]) => ({ name, device: info.device }));
    }
    return this.#cachedList;
  }
}

/* ---------------- call room ---------------- */

class CallRoom {
  #participants = new Set(); // insertion order preserved for payloads
  #ringTimer = null;

  constructor(callId, host) {
    this.callId = callId;
    this.host = host;
    this.invitees = new Set();
    this.startedAt = null;
    this.#participants.add(host);
  }

  get participants() { return [...this.#participants]; }
  get participantCount() { return this.#participants.size; }
  get otherParticipants() { return this.participants.filter((p) => p !== this.host); }
  get wasStarted() { return this.startedAt !== null; }

  hasParticipant(name) { return this.#participants.has(name); }
  addParticipant(name) { this.#participants.add(name); }
  removeParticipant(name) { this.#participants.delete(name); }
  markStarted() { if (!this.startedAt) this.startedAt = Date.now(); }

  armRingTimer(onExpire) {
    this.clearRingTimer();
    this.#ringTimer = setTimeout(onExpire, RING_TIMEOUT_MS);
  }

  clearRingTimer() {
    if (this.#ringTimer) { clearTimeout(this.#ringTimer); this.#ringTimer = null; }
  }
}

/* ---------------- registry: rooms + per-user room index ---------------- */

class CallRegistry {
  #rooms = new Map();       // callId -> CallRoom
  #roomByUser = new Map();  // username -> callId

  add(room) {
    this.#rooms.set(room.callId, room);
    this.#roomByUser.set(room.host, room.callId);
  }

  get(callId) { return this.#rooms.get(callId) ?? null; }
  has(callId) { return this.#rooms.has(callId); }

  delete(callId) {
    const room = this.#rooms.get(callId);
    if (!room) return;
    room.clearRingTimer();
    this.#rooms.delete(callId);
    for (const p of room.participants) {
      if (this.#roomByUser.get(p) === callId) this.#roomByUser.delete(p);
    }
  }

  roomOfUser(name) {
    const callId = this.#roomByUser.get(name);
    return callId ? this.#rooms.get(callId) ?? null : null;
  }

  setUserRoom(name, callId) { this.#roomByUser.set(name, callId); }
  clearUserRoom(name, callId) { if (this.#roomByUser.get(name) === callId) this.#roomByUser.delete(name); }
}

/* ---------------- controller: one instance per connected socket ---------------- */

class CallController {
  constructor({ io, socket, presence, registry }) {
    this.io = io;
    this.socket = socket;
    this.presence = presence;
    this.registry = registry;
    this.user = null;
  }

  get handlers() {
    return {
      'user:join': (p) => this.onUserJoin(p),
      'call:request': (p) => this.onCallRequest(p),
      'call:accept': (p) => this.onCallAccept(p),
      'call:invite': (p) => this.onCallInvite(p),
      'call:reject': (p) => this.onCallReject(p),
      'call:end': (p) => this.onCallEnd(p),
      'chat:message': (p) => this.onChatMessage(p),
      'chat:typing': (p) => this.onChatTyping(p),
      'webrtc:offer': (p) => this.onWebRtcRelay(p, 'webrtc:offer'),
      'webrtc:answer': (p) => this.onWebRtcRelay(p, 'webrtc:answer'),
      'webrtc:ice': (p) => this.onWebRtcRelay(p, 'webrtc:ice'),
      'webrtc:video-kind': (p) => this.onVideoKind(p)
    };
  }

  invoke(handler, payload) {
    try {
      const result = handler.call(this, payload);
      if (result instanceof Promise) result.catch((err) => this.reportError(err));
    } catch (err) {
      this.reportError(err);
    }
  }

  reportError(err) {
    console.error(`Socket handler error (${this.socket.id}):`, err?.message || err);
  }

  emitToUser(name, event, payload) {
    const socketId = this.presence.socketIdOf(name);
    if (socketId) this.io.to(socketId).emit(event, payload);
  }

  emitToRoom(room, event, payload) {
    for (const p of room.participants) this.emitToUser(p, event, payload);
  }

  unavailable(reason) {
    this.socket.emit('call:unavailable', { reason });
  }

  /* ----- presence ----- */

  onUserJoin({ name, device } = {}) {
    const username = String(name ?? '').trim().slice(0, NAME_MAX);
    if (!username) return;
    const normalizedDevice = DEVICES.has(device) ? device : 'desktop';
    const replacedSocketId = this.presence.join(username, this.socket.id, normalizedDevice);
    this.user = username;
    if (replacedSocketId) this.io.to(replacedSocketId).emit('session:replaced');
    this.io.emit('users:update', this.presence.list);
  }

  /* ----- call lifecycle ----- */

  onCallRequest({ to, callId } = {}) {
    const caller = this.user;
    if (!caller || !callId || !to || to === caller) {
      this.unavailable('User is offline or unavailable.');
      return;
    }
    if (this.registry.has(callId)) { this.unavailable('User is offline or busy.'); return; }
    if (!this.presence.isOnline(to) || this.registry.roomOfUser(caller) || this.registry.roomOfUser(to)) {
      this.unavailable('User is offline or busy.');
      return;
    }
    const room = new CallRoom(callId, caller);
    room.invitees.add(to);
    this.registry.add(room);
    room.armRingTimer(() => this.onRingTimeout(room));
    this.emitToUser(to, 'call:incoming', { callId, from: caller });
    this.socket.emit('call:ringing', { callId, to });
  }

  onRingTimeout(room) {
    const current = this.registry.get(room.callId);
    if (!current || current !== room || room.wasStarted) return;
    this.endRoom(room, 'missed');
  }

  onCallAccept({ callId } = {}) {
    const room = this.registry.get(callId);
    const user = this.user;
    if (!room || !user || room.hasParticipant(user)) return;
    if (!room.invitees.has(user)) {
      this.unavailable('You are not invited to this call.');
      return;
    }
    if (room.participantCount >= MAX_PARTICIPANTS) {
      this.unavailable('This call is full (5 participants).');
      return;
    }
    room.invitees.delete(user);
    room.addParticipant(user);
    this.registry.setUserRoom(user, callId);
    if (!room.wasStarted) { room.markStarted(); room.clearRingTimer(); }
    this.emitToRoom(room, 'call:peer-joined', { callId, participant: user, participants: room.participants });
  }

  onCallInvite({ callId, to } = {}) {
    const room = this.registry.get(callId);
    const user = this.user;
    if (!room || !user || !to || !room.hasParticipant(user)) return;
    if (!this.presence.isOnline(to) || to === user || this.registry.roomOfUser(to)) {
      this.unavailable(`${to} is offline or busy.`);
      return;
    }
    if (room.participantCount >= MAX_PARTICIPANTS) {
      this.unavailable('This call is full (5 participants).');
      return;
    }
    room.invitees.add(to);
    this.emitToUser(to, 'call:incoming', { callId, from: user, group: true });
  }

  onCallReject({ callId } = {}) {
    const room = this.registry.get(callId);
    const user = this.user;
    if (!room || !user || room.hasParticipant(user)) return;
    room.invitees.delete(user);
    if (!room.wasStarted) {
      // Nobody has joined yet: the invite was declined, so end the ringing call.
      const targets = new Set([...room.participants, ...room.invitees]);
      this.registry.delete(callId);
      for (const t of targets) this.emitToUser(t, 'call:rejected', { callId });
      saveCallRecord(room, 'rejected');
    } else {
      this.emitToRoom(room, 'call:invite-declined', { callId, from: user });
    }
  }

  onCallEnd({ callId } = {}) {
    const room = this.registry.get(callId);
    if (!room || !this.user || !room.hasParticipant(this.user)) return;
    this.leaveRoom(room, this.user);
  }

  // A participant leaves (or disconnects). Ends the room when fewer than 2 remain.
  leaveRoom(room, username) {
    const wasStarted = room.wasStarted;
    room.removeParticipant(username);
    room.invitees.delete(username);
    this.registry.clearUserRoom(username, room.callId);

    if (room.participantCount === 0) {
      for (const invitee of room.invitees) this.emitToUser(invitee, 'call:cancelled', { callId: room.callId });
      this.registry.delete(room.callId);
      saveCallRecord(room, wasStarted ? 'completed' : 'missed');
      return;
    }

    if (!wasStarted) {
      this.endRoom(room, 'missed');
      return;
    }

    this.emitToRoom(room, 'call:peer-left', { callId: room.callId, participant: username, participants: room.participants });
    if (room.participantCount === 1) {
      const [last] = room.participants;
      this.registry.delete(room.callId);
      this.emitToUser(last, 'call:ended', { callId: room.callId });
      saveCallRecord(room, 'completed');
    }
  }

  // Destroys a room and notifies everyone tied to it.
  endRoom(room, status) {
    const targets = new Set([...room.participants, ...room.invitees]);
    this.registry.delete(room.callId);
    for (const t of targets) this.emitToUser(t, 'call:cancelled', { callId: room.callId });
    saveCallRecord(room, status);
  }

  /* ----- chat ----- */

  onChatMessage({ callId, text } = {}) {
    const room = this.registry.get(callId);
    const user = this.user;
    const clean = String(text ?? '').trim().slice(0, CHAT_MAX);
    if (!room || !user || !clean || !room.hasParticipant(user)) return;
    const message = { callId, sender: user, text: clean, createdAt: new Date().toISOString() };
    this.emitToRoom(room, 'chat:message', message);
    saveChatMessage(message);
  }

  // Typing indicator: relay only to other participants in the same call.
  onChatTyping({ callId, typing } = {}) {
    const room = this.registry.get(callId);
    const user = this.user;
    if (!room || !user || !room.hasParticipant(user)) return;
    const flag = !!typing;
    for (const p of room.participants) {
      if (p !== user) this.emitToUser(p, 'chat:typing', { from: user, typing: flag });
    }
  }

  /* ----- WebRTC signaling: validated relay only ----- */

  onWebRtcRelay({ to, callId, offer, answer, candidate, videoKind } = {}, event) {
    const user = this.user;
    if (!user || !to) return;
    const room = this.registry.get(callId);
    if (!room || !room.hasParticipant(user) || !room.hasParticipant(to)) return;
    const body = event === 'webrtc:offer' ? offer : event === 'webrtc:answer' ? answer : candidate;
    if (body === undefined || body === null) return;
    const key = event === 'webrtc:offer' ? 'offer' : event === 'webrtc:answer' ? 'answer' : 'candidate';
    const payload = { from: user, callId, [key]: body };
    if (event !== 'webrtc:ice' && ['none', 'camera', 'screen'].includes(videoKind)) payload.videoKind = videoKind;
    this.emitToUser(to, event, payload);
  }

  onVideoKind({ to, callId, videoKind } = {}) {
    const user = this.user;
    if (!user || !to || !['none', 'camera', 'screen'].includes(videoKind)) return;
    const room = this.registry.get(callId);
    if (!room || !room.hasParticipant(user) || !room.hasParticipant(to)) return;
    this.emitToUser(to, 'webrtc:video-kind', { from: user, callId, videoKind });
  }

  /* ----- teardown ----- */

  onDisconnect() {
    const name = this.presence.removeBySocket(this.socket.id);
    if (!name) return;
    const room = this.registry.roomOfUser(name);
    if (room) this.leaveRoom(room, name);
    this.io.emit('users:update', this.presence.list);
  }
}

export function registerSocketHandlers(io) {
  const presence = new Presence();
  const registry = new CallRegistry();

  io.on('connection', (socket) => {
    const controller = new CallController({ io, socket, presence, registry });
    for (const [event, handler] of Object.entries(controller.handlers)) {
      socket.on(event, (payload) => controller.invoke(handler, payload));
    }
    socket.on('disconnect', () => controller.onDisconnect());
  });
}
