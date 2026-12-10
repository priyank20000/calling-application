import mongoose from 'mongoose';
import Call from '../models/Call.js';
import ChatMessage from '../models/ChatMessage.js';
import DirectMessage from '../models/DirectMessage.js';

const MAX_PARTICIPANTS = 5;
const RING_TIMEOUT_MS = 60_000;
const DEVICES = new Set(['mobile', 'tablet', 'desktop']);
const NAME_MAX = 24;
const CHAT_MAX = 500;
const DM_MAX = 500;
// Keeps a call alive across a browser reload: the disconnecting socket gets
// this long to rejoin before the room is torn down.
const DISCONNECT_GRACE_MS = 60_000;
const DM_FLUSH_MS = 2_000;
// Snapchat-style self-destruct: nothing written here lives past 24 hours.
const MESSAGE_TTL_MS = 24 * 60 * 60 * 1000;
const REPLY_TEXT_MAX = 200;
const REACTION_ALLOWED = new Set(['heart']);

function expiryDate() { return new Date(Date.now() + MESSAGE_TTL_MS); }

// Sanitizes an optional quote-reply attachment from the client.
function sanitizeReplyTo(replyTo) {
  if (!replyTo || typeof replyTo !== 'object') return undefined;
  const id = String(replyTo.id ?? '').slice(0, 80);
  const senderName = String(replyTo.senderName ?? '').trim().slice(0, NAME_MAX);
  const text = String(replyTo.text ?? '').trim().slice(0, REPLY_TEXT_MAX);
  if (!id || !senderName) return undefined;
  return { id, senderName, text };
}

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
      durationSeconds: room.startedAt ? Math.max(0, Math.floor((Date.now() - room.startedAt) / 1000)) : 0,
      expiresAt: expiryDate()
    });
  } catch (err) {
    console.error('Call history save failed:', err.message);
  }
}

function saveChatMessage(message) {
  ChatMessage.create({ ...message, expiresAt: expiryDate() })
    .catch((err) => console.error('Chat save failed:', err.message));
}

const dmWrites = new Map(); // "from|to" -> { text, timer }

// Debounced so a burst of messages only pays one write per direction.
function saveDirectMessage(message) {
  const key = `${message.from}|${message.to}`;
  const existing = dmWrites.get(key);
  if (existing) {
    existing.text = message.text;
    return;
  }
  const entry = { text: message.text, timer: null };
  entry.timer = setTimeout(() => {
    dmWrites.delete(key);
    DirectMessage.create({
      from: message.from,
      to: message.to,
      text: entry.text,
      replyTo: message.replyTo || undefined,
      expiresAt: expiryDate()
    }).catch((err) => console.error('DM save failed:', err.message));
  }, DM_FLUSH_MS);
  dmWrites.set(key, entry);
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
  #graceTimers = new Map();  // username -> pending leave timer

  constructor(callId, host, callType = 'audio') {
    this.callId = callId;
    this.host = host;
    this.callType = callType === 'video' ? 'video' : 'audio';
    this.createdAt = Date.now();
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
  markVideo() { this.callType = 'video'; }

  armRingTimer(onExpire) {
    this.clearRingTimer();
    this.#ringTimer = setTimeout(onExpire, RING_TIMEOUT_MS);
  }

  clearRingTimer() {
    if (this.#ringTimer) { clearTimeout(this.#ringTimer); this.#ringTimer = null; }
  }

  // While a reloading user is reconnected, their departure is on hold.
  armLeaveGrace(name, onExpire) {
    this.clearLeaveGrace(name);
    const timer = setTimeout(() => {
      this.#graceTimers.delete(name);
      onExpire();
    }, DISCONNECT_GRACE_MS);
    this.#graceTimers.set(name, timer);
  }

  clearLeaveGrace(name) {
    const timer = this.#graceTimers.get(name);
    if (timer) { clearTimeout(timer); this.#graceTimers.delete(name); }
  }

  destroy() {
    this.clearRingTimer();
    for (const timer of this.#graceTimers.values()) clearTimeout(timer);
    this.#graceTimers.clear();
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
    room.destroy();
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
      'dm:send': (p) => this.onDmSend(p),
      'call:rejoin': (p) => this.onCallRejoin(p),
      'call:request': (p) => this.onCallRequest(p),
      'call:accept': (p) => this.onCallAccept(p),
      'call:invite': (p) => this.onCallInvite(p),
      'call:reject': (p) => this.onCallReject(p),
      'call:end': (p) => this.onCallEnd(p),
      'chat:message': (p) => this.onChatMessage(p),
      'chat:typing': (p) => this.onChatTyping(p),
      'dm:read': (p) => this.onDmRead(p),
      'dm:reaction': (p) => this.onDmReaction(p),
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

  onDmSend({ to, text, replyTo } = {}) {
    const user = this.user;
    const clean = String(text ?? '').trim().slice(0, DM_MAX);
    if (!user || !to || to === user || !clean || !this.presence.isOnline(to)) return;
    const message = {
      from: user,
      to,
      text: clean,
      replyTo: sanitizeReplyTo(replyTo),
      createdAt: new Date().toISOString()
    };
    if (!message.replyTo) delete message.replyTo;
    this.emitToUser(to, 'dm:message', message);
    this.socket.emit('dm:sent', message);
    saveDirectMessage(message);
  }

  // Read receipts: the reader announces they opened a chat; the other side
  // flips "Delivered" to "Opened/Seen". Also stamps readAt on the stored
  // messages so the status survives a reload.
  onDmRead({ from } = {}) {
    const reader = this.user;
    if (!reader || !from || from === reader) return;
    const readAt = new Date().toISOString();
    this.emitToUser(from, 'dm:read', { by: reader, readAt });
    if (mongoose.connection.readyState === 1) {
      DirectMessage.updateMany(
        { from, to: reader, readAt: { $exists: false } },
        { $set: { readAt: new Date() } }
      ).catch((err) => console.error('Read receipt save failed:', err.message));
    }
  }

  // Heart reactions: relay the toggle to the other participant so both sides
  // animate; each client keeps its own copy in localStorage.
  onDmReaction({ to, messageId, reaction } = {}) {
    const user = this.user;
    const id = String(messageId ?? '').slice(0, 80);
    if (!user || !to || to === user || !id) return;
    const kind = reaction === null ? null : String(reaction ?? '');
    if (!REACTION_ALLOWED.has(kind) && kind !== null) return;
    this.emitToUser(to, 'dm:reaction', { from: user, messageId: id, reaction: kind, reactedAt: new Date().toISOString() });
  }

  // Sent right after user:join when the reload happened mid-call. Re-admits
  // the user into the room they never left (their socket did), so WebRTC
  // renegotiation can resume without dropping the other side.
  onCallRejoin({ callId } = {}) {
    const user = this.user;
    const room = this.registry.get(callId);
    if (!user || !room || !room.hasParticipant(user)) return;
    room.clearLeaveGrace(user);
    this.registry.setUserRoom(user, callId);
    if (room.wasStarted) {
      this.emitToRoom(room, 'call:peer-rejoined', { callId, participant: user, participants: room.participants });
    }
  }

  /* ----- call lifecycle ----- */

  onCallRequest({ to, callId, callType } = {}) {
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
    const room = new CallRoom(callId, caller, callType);
    room.invitees.add(to);
    this.registry.add(room);
    room.armRingTimer(() => this.onRingTimeout(room));
    this.emitToUser(to, 'call:incoming', { callId, from: caller, callType: room.callType });
    this.socket.emit('call:ringing', { callId, to });
  }

  emitCallSummary(room, status, targets, participants = targets) {
    const endedAt = Date.now();
    const startedAt = room.startedAt || room.createdAt;
    const payload = {
      type: 'call-event',
      callId: room.callId,
      caller: room.host,
      participants: [...new Set(participants)],
      callType: room.callType,
      status,
      startedAt: new Date(startedAt).toISOString(),
      endedAt: new Date(endedAt).toISOString(),
      durationSeconds: room.startedAt ? Math.max(0, Math.floor((endedAt - room.startedAt) / 1000)) : 0,
      createdAt: new Date(endedAt).toISOString()
    };
    for (const target of new Set(targets)) this.emitToUser(target, 'call:summary', payload);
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
    this.emitToUser(to, 'call:incoming', { callId, from: user, group: true, callType: room.callType });
  }

  onCallReject({ callId } = {}) {
    const room = this.registry.get(callId);
    const user = this.user;
    if (!room || !user || room.hasParticipant(user)) return;
    const targets = new Set([...room.participants, ...room.invitees, user]);
    room.invitees.delete(user);
    if (!room.wasStarted) {
      // Nobody has joined yet: the invite was declined, so end the ringing call.
      this.registry.delete(callId);
      for (const t of targets) this.emitToUser(t, 'call:rejected', { callId });
      this.emitCallSummary(room, 'rejected', targets, targets);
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
    const beforeParticipants = room.participants;
    const beforeInvitees = [...room.invitees];
    const targets = new Set([...beforeParticipants, ...beforeInvitees, username]);
    const summaryParticipants = [...targets];
    room.clearLeaveGrace(username);
    room.removeParticipant(username);
    room.invitees.delete(username);
    this.registry.clearUserRoom(username, room.callId);

    if (room.participantCount === 0) {
      for (const invitee of room.invitees) this.emitToUser(invitee, 'call:cancelled', { callId: room.callId });
      this.registry.delete(room.callId);
      this.emitCallSummary(room, wasStarted ? 'completed' : 'missed', targets, summaryParticipants);
      saveCallRecord(room, wasStarted ? 'completed' : 'missed');
      return;
    }

    if (!wasStarted) {
      this.endRoom(room, 'missed', targets, summaryParticipants);
      return;
    }

    this.emitToRoom(room, 'call:peer-left', { callId: room.callId, participant: username, participants: room.participants });
    if (room.participantCount === 1) {
      const [last] = room.participants;
      this.registry.delete(room.callId);
      this.emitToUser(last, 'call:ended', { callId: room.callId });
      this.emitCallSummary(room, 'completed', targets, summaryParticipants);
      saveCallRecord(room, 'completed');
    }
  }

  // Destroys a room and notifies everyone tied to it.
  endRoom(room, status, targetNames, participantNames) {
    const targets = targetNames || new Set([...room.participants, ...room.invitees]);
    const participants = participantNames || [...targets];
    this.registry.delete(room.callId);
    for (const t of targets) this.emitToUser(t, 'call:cancelled', { callId: room.callId });
    this.emitCallSummary(room, status, targets, participants);
    saveCallRecord(room, status);
  }

  /* ----- chat ----- */

  onChatMessage({ callId, text, replyTo } = {}) {
    const room = this.registry.get(callId);
    const user = this.user;
    const clean = String(text ?? '').trim().slice(0, CHAT_MAX);
    if (!room || !user || !clean || !room.hasParticipant(user)) return;
    const message = {
      callId,
      sender: user,
      text: clean,
      replyTo: sanitizeReplyTo(replyTo),
      createdAt: new Date().toISOString()
    };
    if (!message.replyTo) delete message.replyTo;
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
    if (videoKind === 'camera' || videoKind === 'screen') room.markVideo();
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
    if (videoKind === 'camera' || videoKind === 'screen') room.markVideo();
    this.emitToUser(to, 'webrtc:video-kind', { from: user, callId, videoKind });
  }

  /* ----- teardown ----- */

  onDisconnect() {
    const name = this.presence.removeBySocket(this.socket.id);
    if (!name) return;
    const room = this.registry.roomOfUser(name);
    if (room && room.hasParticipant(name) && room.wasStarted) {
      // Likely a reload: hold the seat open so the next user:join +
      // call:rejoin can resume instead of ending the call for everyone.
      room.armLeaveGrace(name, () => {
        if (this.registry.get(room.callId) === room && room.hasParticipant(name)) {
          this.leaveRoom(room, name);
        }
      });
    } else if (room) {
      this.leaveRoom(room, name);
    }
    this.io.emit('users:update', this.presence.list);
  }
}

// Safety net alongside the MongoDB TTL indexes: the TTL sweeper only runs
// about once a minute, so an explicit pass removes expired rows right away.
export function startExpiryCleanup() {
  const sweep = async () => {
    if (mongoose.connection.readyState !== 1) return;
    const cutoff = new Date();
    try {
      await Promise.all([
        Call.deleteMany({ expiresAt: { $lte: cutoff } }),
        ChatMessage.deleteMany({ expiresAt: { $lte: cutoff } }),
        DirectMessage.deleteMany({ expiresAt: { $lte: cutoff } })
      ]);
    } catch (err) {
      console.warn('Expiry cleanup failed:', err.message);
    }
  };
  sweep();
  setInterval(sweep, 60_000);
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
