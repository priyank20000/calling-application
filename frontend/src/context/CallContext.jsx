import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { connectSocket, fetchCallHistory, fetchDmThread, SERVER_URL, detectDevice } from '../services/socket.js';
import { getMicrophone, createPeerConnection } from '../services/webrtc.js';
import { createVoiceStream, voiceRatio, createVolumeBoost, createVolumeDetector } from '../services/audioProcessor.js';
import { incomingRingtone, requestNotificationPermission, showIncomingNotification } from '../services/ringtone.js';
import { getCallEvents, mergeConversationItems, saveCallEvent } from '../services/callEvents.js';
import {
  applyReaction, loadReactions, loadThreads, markThreadRead, pruneExpired,
  saveReaction, saveThread, withMessageId
} from '../services/messages.js';
import { useAuth } from './AuthContext.jsx';

const CallContext = createContext(null);

// Remembers the live call so a page reload can rejoin instead of hanging up.
const RELOAD_KEY = 'wave-active-call';

function saveReloadState(state) {
  try {
    if (state) sessionStorage.setItem(RELOAD_KEY, JSON.stringify(state));
    else sessionStorage.removeItem(RELOAD_KEY);
  } catch { /* storage unavailable */ }
}

function readReloadState() {
  try {
    const raw = sessionStorage.getItem(RELOAD_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw);
    return state && state.callId ? state : null;
  } catch { return null; }
}

function newPeerState() {
  return { pc: null, candidates: [], stream: null, remoteVideoKind: 'none' };
}

export function CallProvider({ children }) {
  const { user, profile, logout: authLogout } = useAuth();
  const [name, setName] = useState('');
  const [device] = useState(detectDevice);
  const [joined, setJoined] = useState(false);
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState('Connect with someone');
  const [call, setCall] = useState(null); // { callId, phase, participants: [me, ...peers] }
  const [remoteStreams, setRemoteStreams] = useState({}); // username -> audio/camera MediaStream
  const [remoteScreenStreams, setRemoteScreenStreams] = useState({}); // username -> screen-share MediaStream
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [history, setHistory] = useState([]);
  const [messages, setMessages] = useState([]);
  const [volume, setVolume] = useState(100);
  const [voice, setVoice] = useState('natural');
  const [denoise, setDenoise] = useState(true);
  const [typingUsers, setTypingUsers] = useState([]);
  const [activeSpeakers, setActiveSpeakers] = useState([]);
  const [cameraStream, setCameraStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [dmMessages, setDmMessages] = useState([]);
  const [dmReplyTo, setDmReplyTo] = useState(null);
  const [dmReactions, setDmReactions] = useState({});
  const [heartBurst, setHeartBurst] = useState(null); // { messageId, at }
  const [usersReadAt, setUsersReadAt] = useState({}); // peer -> when they last opened our chat

  const socketRef = useRef(null);
  const peersRef = useRef(new Map()); // username -> peer state
  const streamRef = useRef(null);
  const rawStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const callRef = useRef(null);
  const boostRef = useRef(null);
  const voiceFxRef = useRef(null);
  const voiceSelRef = useRef('natural');
  const denoiseRef = useRef(true);
  const typingTimersRef = useRef({});
  const cameraStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const recorderRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordCtxRef = useRef(null);
  const attachedStreamsRef = useRef(new Set());
  const remoteStreamsRef = useRef({});
  const remoteMediaStreamsRef = useRef(new Map());
  const remoteScreenStreamsRef = useRef(new Map());
  const speakerAnalyzersRef = useRef(new Map());
  const dmPeerRef = useRef(null);
  const dmMessagesRef = useRef([]);
  const dmReadAtRef = useRef({}); // peer -> timestamp we last announced "opened"

  useEffect(() => { callRef.current = call; }, [call]);
  useEffect(() => { dmMessagesRef.current = dmMessages; }, [dmMessages]);

  // A message counts as "seen" once the reader has it on screen with the chat
  // open; anything delivered but never opened stays "Delivered".
  function messageStatus(message, peerReadAt) {
    if (message.from !== name) return null;
    if (message.readAt) return { label: 'Seen', at: message.readAt };
    if (peerReadAt) return { label: 'Opened', at: peerReadAt };
    return { label: 'Delivered', at: message.createdAt };
  }

  function persistDm(peer, updater) {
    setDmMessages((prev) => {
      const next = updater(prev);
      saveThread(peer, next.filter((m) => !m.type));
      return next;
    });
  }

  function setPeerReadAt(peer, readAt) {
    setUsersReadAt((prev) => ({ ...prev, [peer]: readAt }));
  }
  useEffect(() => {
    if (!call) return;
    if (call.phase === 'incoming') { saveReloadState(null); return; }
    saveReloadState({ callId: call.callId, inviter: call.inviter || null, mediaType: call.mediaType || 'audio' });
  }, [call]);
  useEffect(() => {
    voiceSelRef.current = voice;
    if (voiceFxRef.current) voiceFxRef.current.setRatio(voiceRatio(voice));
  }, [voice]);
  useEffect(() => { boostRef.current?.setVolume(volume); }, [volume]);
  useEffect(() => {
    denoiseRef.current = denoise;
    voiceFxRef.current?.setDenoise(denoise);
  }, [denoise]);

  useEffect(() => { remoteStreamsRef.current = remoteStreams; }, [remoteStreams]);

  useEffect(() => {
    if (!recording) { setRecordingSeconds(0); return; }
    const timer = setInterval(() => setRecordingSeconds(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    if (!call || call.phase !== 'active') return;
    const timer = setInterval(() => setSeconds(v => v + 1), 1000);
    return () => clearInterval(timer);
  }, [call?.phase]);

  useEffect(() => {
    if (!joined) return;
    // Refetch whenever `call` flips (start/end). The slight delay after a call
    // ends gives the backend time to persist the record before we read it.
    const t = setTimeout(() => {
      fetchCallHistory(name).then(setHistory).catch(() => { });
    }, call ? 0 : 600);
    return () => clearTimeout(t);
  }, [joined, name, call]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const onUsers = list => setUsers(list.filter(u => u.name !== name));

    const onIncoming = ({ callId, from, callType }) => {
      if (callRef.current) {
        socket.emit('call:reject', { callId });
        return;
      }
      setSeconds(0);
      setMessages([]);
      setCall({ callId, phase: 'incoming', participants: [name, from], inviter: from, mediaType: callType || 'audio' });
      setStatus(`${from} is calling you`);
      incomingRingtone.start();
      showIncomingNotification(from);
    };

    const onRinging = ({ to }) => {
      setStatus(`Calling ${to}…`);
      setCall(c => c ? { ...c, phase: 'ringing' } : c);
    };

    // Fired for every participant (including me) joining the room.
    const onPeerJoined = ({ callId, participant, participants }) => {
      const current = callRef.current;
      if (!current || current.callId !== callId) return;
      setCall(c => c ? { ...c, participants, phase: participants.length > 1 ? 'active' : c.phase } : c);
      setStatus(participants.length > 2 ? `Group call · ${participants.length} people` : `Connected with ${participant}`);
      if (participant === name) return; // my own join event; the existing peer connects to me
      // I initiate the connection toward the new participant.
      connectToPeer(socket, participant, callId, true).catch(e => handleMediaError(e));
    };

    const onPeerLeft = ({ callId, participant, participants }) => {
      const current = callRef.current;
      if (!current || current.callId !== callId) return;
      closePeer(participant);
      setRemoteStreams(prev => {
        const next = { ...prev }; delete next[participant]; return next;
      });
      setRemoteScreenStreams(prev => {
        const next = { ...prev }; delete next[participant]; return next;
      });
      remoteMediaStreamsRef.current.delete(participant);
      remoteScreenStreamsRef.current.delete(participant);
      if (participants.length <= 1) return finishCall(false, 'Call ended');
      setCall(c => c ? { ...c, participants } : c);
      setStatus(`Group call · ${participants.length} people`);
    };

    const onOffer = async ({ from, callId, offer, videoKind }) => {
      const current = callRef.current;
      if (!current || current.callId !== callId) return;
      try {
        await ensureStream();
        const peer = peersRef.current.get(from) || newPeerState();
        peer.remoteVideoKind = videoKind || 'camera';
        let pc = peer.pc;
        if (!pc) {
          pc = createPeerConnection({
            socket, peerName: from, callId,
            onRemoteTrack: event => attachRemoteTrack(from, event, peer.remoteVideoKind),
            onConnected: () => { },
            onInterrupted: () => setStatus(`Connection to ${from} interrupted.`)
          });
          peer.pc = pc;
          peersRef.current.set(from, peer);
          streamRef.current.getTracks().forEach(track => pc.addTrack(track, streamRef.current));
          const videoTrack = currentVideoTrack();
          if (videoTrack) pc.addTrack(videoTrack, streamRef.current);
        }
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { to: from, callId, answer, videoKind: currentVideoKind() });
        for (const candidate of peer.candidates) await pc.addIceCandidate(candidate);
        peer.candidates = [];
      } catch (e) { handleMediaError(e); }
    };

    const onAnswer = async ({ from, callId, answer, videoKind }) => {
      const peer = peersRef.current.get(from);
      if (callRef.current?.callId !== callId || !peer?.pc) return;
      peer.remoteVideoKind = videoKind || 'camera';
      await peer.pc.setRemoteDescription(new RTCSessionDescription(answer));
      for (const candidate of peer.candidates) await peer.pc.addIceCandidate(candidate);
      peer.candidates = [];
    };

    const onIce = async ({ from, callId, candidate }) => {
      if (callRef.current?.callId !== callId || !candidate) return;
      const ice = new RTCIceCandidate(candidate);
      const peer = peersRef.current.get(from);
      if (peer?.pc?.remoteDescription) await peer.pc.addIceCandidate(ice);
      else if (peer) peer.candidates.push(ice);
    };

    const onVideoKind = ({ from, callId, videoKind }) => {
      if (callRef.current?.callId !== callId) return;
      setRemoteVideoKind(from, videoKind);
    };

    const onRejected = () => finishCall(false, 'Call declined');
    const onInviteDeclined = ({ from }) => setStatus(`${from} declined the invite`);
    const onCancelled = () => finishCall(false, 'Call cancelled');
    const onEnded = () => finishCall(false, 'Call ended');
    const onUnavailable = ({ reason }) => { saveReloadState(null); setStatus(reason); setCall(null); };
    const onReplaced = () => { cleanupMedia(); setJoined(false); setStatus('You are calling from another device.'); };
    const onPeerRejoined = ({ callId, participant, participants }) => {
      const current = callRef.current;
      if (!current || current.callId !== callId) return;
      setCall(c => c ? { ...c, participants, phase: 'active' } : c);
      if (participant !== name) {
        setStatus(`${participant} reconnected`);
        return;
      }
      setStatus('Call restored');
      for (const peerName of participants) {
        if (peerName !== name && !peersRef.current.has(peerName)) {
          connectToPeer(socket, peerName, callId, true).catch(e => handleMediaError(e));
        }
      }
    };
    const onDmMessage = (rawMessage) => {
      const message = withMessageId(rawMessage);
      const peer = message.from === name ? message.to : message.from;
      const active = dmPeerRef.current;
      if (message.from !== peer && message.to !== peer) return;
      if (!active || active !== peer) {
        // Message for a conversation that is not open: keep it in localStorage
        // so it appears when that chat is opened.
        const stored = loadThreads()[peer] || [];
        saveThread(peer, pruneExpired([...stored, message]));
        return;
      }
      setDmMessages((prev) => {
        const next = pruneExpired([...prev, message]);
        saveThread(peer, next.filter((m) => !m.type));
        return next;
      });
    };

    // The peer opened our chat: everything we sent flips to "Opened/Seen".
    const onDmRead = ({ by, readAt }) => {
      if (!by) return;
      setUsersReadAt((prev) => ({ ...prev, [by]: readAt }));
      setDmMessages((prev) => {
        const next = markThreadRead(by, prev, readAt);
        return next;
      });
    };

    const onDmReaction = ({ messageId, reaction, reactedAt }) => {
      if (!messageId) return;
      const peer = dmPeerRef.current;
      const nextMessages = applyReaction(dmMessagesRef.current, messageId, reaction ? reactedAt : null);
      if (peer) saveThread(peer, nextMessages.filter((m) => !m.type));
      setDmMessages(nextMessages);
      if (reaction && reactedAt) setHeartBurst({ messageId, at: reactedAt });
      setDmReactions(loadReactions());
    };
    const onCallSummary = (summary) => {
      const event = { ...summary, type: 'call-event' };
      saveCallEvent(event);
      const peer = dmPeerRef.current;
      if (!peer || !event.participants?.includes(name) || !event.participants.includes(peer)) return;
      setDmMessages((prev) => mergeConversationItems(prev, getCallEvents(), name, peer));
    };
    const onChatMessage = (message) => {
      setMessages(prev => [...prev, message]);
      if (message?.sender && message.sender !== name) {
        clearTimeout(typingTimersRef.current[message.sender]);
        setTypingUsers(prev => prev.filter(u => u !== message.sender));
      }
    };

    const onTyping = ({ from, typing }) => {
      if (!from || from === name) return;
      setTypingUsers(prev => {
        const without = prev.filter(u => u !== from);
        return typing ? (without.includes(from) ? without : [...without, from]) : without;
      });
      clearTimeout(typingTimersRef.current[from]);
      if (typing) {
        typingTimersRef.current[from] = setTimeout(() => {
          setTypingUsers(prev => prev.filter(u => u !== from));
        }, 3000);
      }
    };

    socket.on('users:update', onUsers);
    socket.on('call:incoming', onIncoming);
    socket.on('call:ringing', onRinging);
    socket.on('call:peer-joined', onPeerJoined);
    socket.on('call:peer-left', onPeerLeft);
    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice', onIce);
    socket.on('webrtc:video-kind', onVideoKind);
    socket.on('call:rejected', onRejected);
    socket.on('call:invite-declined', onInviteDeclined);
    socket.on('call:cancelled', onCancelled);
    socket.on('call:ended', onEnded);
    socket.on('call:unavailable', onUnavailable);
    socket.on('session:replaced', onReplaced);
    socket.on('call:peer-rejoined', onPeerRejoined);
    socket.on('dm:message', onDmMessage);
    socket.on('dm:read', onDmRead);
    socket.on('dm:reaction', onDmReaction);
    socket.on('call:summary', onCallSummary);
    socket.on('chat:message', onChatMessage);
    socket.on('chat:typing', onTyping);
    return () => {
      socket.off('users:update', onUsers); socket.off('call:incoming', onIncoming);
      socket.off('call:ringing', onRinging); socket.off('call:peer-joined', onPeerJoined);
      socket.off('call:peer-left', onPeerLeft);
      socket.off('webrtc:offer', onOffer); socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice', onIce); socket.off('webrtc:video-kind', onVideoKind); socket.off('call:rejected', onRejected);
      socket.off('call:invite-declined', onInviteDeclined);
      socket.off('call:cancelled', onCancelled); socket.off('call:ended', onEnded);
      socket.off('call:unavailable', onUnavailable); socket.off('session:replaced', onReplaced);
      socket.off('call:peer-rejoined', onPeerRejoined);
      socket.off('dm:message', onDmMessage);
      socket.off('dm:read', onDmRead);
      socket.off('dm:reaction', onDmReaction);
      socket.off('call:summary', onCallSummary);
      socket.off('chat:message', onChatMessage);
      socket.off('chat:typing', onTyping);
    };
  }, [joined, name]);

  function handleMediaError(e) {
    alert(`Microphone error: ${e.message}`);
    finishCall(true);
  }

  // The ringtone plays only while the receiver is being asked to accept.
  useEffect(() => {
    if (!call || call.phase !== 'incoming') incomingRingtone.stop();
  }, [call?.phase, call]);

  async function ensureStream() {
    if (streamRef.current) return;
    const raw = await getMicrophone();
    streamRef.current = await prepareStream(raw);
    startSpeakerDetection(name, raw);
  }

  function setSpeakerActive(speaker, active) {
    setActiveSpeakers((current) => {
      if (active && !current.includes(speaker)) return [...current, speaker];
      if (!active) return current.filter((currentSpeaker) => currentSpeaker !== speaker);
      return current;
    });
  }

  function startSpeakerDetection(speaker, stream) {
    const existing = speakerAnalyzersRef.current.get(speaker);
    if (existing?.streamId === stream.id) return;
    existing?.stop();
    const stop = createVolumeDetector(stream, (speaking) => setSpeakerActive(speaker, speaking));
    speakerAnalyzersRef.current.set(speaker, { streamId: stream.id, stop });
  }

  function stopSpeakerDetection(speaker) {
    const analyzer = speakerAnalyzersRef.current.get(speaker);
    if (!analyzer) return;
    analyzer.stop();
    speakerAnalyzersRef.current.delete(speaker);
    setSpeakerActive(speaker, false);
  }

  // Initiate (isInitiator) or prepare (receiver) a peer connection.
  async function connectToPeer(socket, peerName, callId, isInitiator) {
    await ensureStream();
    const peer = newPeerState();
    peer.pc = createPeerConnection({
      socket, peerName, callId,
      onRemoteTrack: event => attachRemoteTrack(peerName, event, peer.remoteVideoKind),
      onConnected: () => { },
      onInterrupted: () => setStatus(`Connection to ${peerName} interrupted.`)
    });
    peersRef.current.set(peerName, peer);
    streamRef.current.getTracks().forEach(track => peer.pc.addTrack(track, streamRef.current));
    const videoTrack = currentVideoTrack();
    if (videoTrack) peer.pc.addTrack(videoTrack, streamRef.current);
    if (isInitiator) {
      const offer = await peer.pc.createOffer();
      await peer.pc.setLocalDescription(offer);
      socket.emit('webrtc:offer', { to: peerName, callId, offer, videoKind: currentVideoKind() });
    }
  }

  function setRemoteVideoKind(peerName, videoKind) {
    const peer = peersRef.current.get(peerName);
    if (peer) peer.remoteVideoKind = videoKind;
    const mediaStream = remoteMediaStreamsRef.current.get(peerName);
    const screenStream = remoteScreenStreamsRef.current.get(peerName);
    const currentVideoTrack = screenStream?.getVideoTracks()[0] || mediaStream?.getVideoTracks()[0];

    if (videoKind === 'screen') {
      mediaStream?.getVideoTracks().forEach(track => mediaStream.removeTrack(track));
      if (currentVideoTrack) {
        const nextScreenStream = screenStream || new MediaStream();
        nextScreenStream.getVideoTracks().forEach(track => nextScreenStream.removeTrack(track));
        nextScreenStream.addTrack(currentVideoTrack);
        remoteScreenStreamsRef.current.set(peerName, nextScreenStream);
        setRemoteScreenStreams(prev => ({ ...prev, [peerName]: nextScreenStream }));
      }
      if (mediaStream) setRemoteStreams(prev => ({ ...prev, [peerName]: mediaStream }));
      return;
    }

    screenStream?.getVideoTracks().forEach(track => screenStream.removeTrack(track));
    remoteScreenStreamsRef.current.delete(peerName);
    setRemoteScreenStreams(prev => {
      const next = { ...prev };
      delete next[peerName];
      return next;
    });

    if (videoKind === 'camera' && currentVideoTrack) {
      const nextMediaStream = mediaStream || new MediaStream();
      if (!nextMediaStream.getTracks().some(track => track.id === currentVideoTrack.id)) {
        nextMediaStream.addTrack(currentVideoTrack);
      }
      remoteMediaStreamsRef.current.set(peerName, nextMediaStream);
      setRemoteStreams(prev => ({ ...prev, [peerName]: nextMediaStream }));
      return;
    }

    mediaStream?.getVideoTracks().forEach(track => mediaStream.removeTrack(track));
    if (mediaStream) setRemoteStreams(prev => ({ ...prev, [peerName]: mediaStream }));
  }

  function attachRemoteTrack(peerName, event, videoKind) {
    const track = event.track;
    if (!track) return;
    const isScreen = track.kind === 'video' && videoKind === 'screen';
    const streamsRef = isScreen ? remoteScreenStreamsRef : remoteMediaStreamsRef;
    let stream = streamsRef.current.get(peerName);
    if (!stream) {
      stream = new MediaStream();
      streamsRef.current.set(peerName, stream);
    }
    if (isScreen) stream.getVideoTracks().forEach(existing => stream.removeTrack(existing));
    if (!stream.getTracks().some(existing => existing.id === track.id)) stream.addTrack(track);

    if (isScreen) {
      setRemoteScreenStreams(prev => ({ ...prev, [peerName]: stream }));
      return;
    }

    setRemoteStreams(prev => ({ ...prev, [peerName]: stream }));
    if (track.kind !== 'audio') return;
    startSpeakerDetection(peerName, stream);
    if (attachedStreamsRef.current.has(stream.id)) return;
    attachedStreamsRef.current.add(stream.id);
    try {
      if (!boostRef.current) boostRef.current = createVolumeBoost(volume);
      boostRef.current.attach(stream);
      if (remoteAudioRef.current) remoteAudioRef.current.muted = true;
    } catch (err) {
      console.warn('Volume boost unavailable:', err.message);
      if (remoteAudioRef.current) remoteAudioRef.current.muted = false;
    }
  }

  async function prepareStream(rawStream) {
    rawStreamRef.current = rawStream;
    try {
      const fx = await createVoiceStream(rawStream);
      voiceFxRef.current = fx;
      fx.setRatio(voiceRatio(voiceSelRef.current));
      fx.setDenoise(denoiseRef.current);
      return fx.stream;
    } catch (err) {
      console.warn('Voice changer unavailable, sending natural voice:', err.message);
      voiceFxRef.current = null;
      return rawStream;
    }
  }

  function closePeer(peerName) {
    const peer = peersRef.current.get(peerName);
    if (!peer) return;
    if (peer.pc) { peer.pc.ontrack = null; peer.pc.close(); }
    stopSpeakerDetection(peerName);
    remoteMediaStreamsRef.current.delete(peerName);
    remoteScreenStreamsRef.current.delete(peerName);
    peersRef.current.delete(peerName);
  }

  function cleanupMedia() {
    for (const peerName of [...peersRef.current.keys()]) closePeer(peerName);
    peersRef.current.clear();
    for (const speaker of speakerAnalyzersRef.current.keys()) stopSpeakerDetection(speaker);
    speakerAnalyzersRef.current.clear();
    setActiveSpeakers([]);
    streamRef.current = null;
    if (cameraStreamRef.current) { cameraStreamRef.current.getTracks().forEach(t => t.stop()); cameraStreamRef.current = null; setCameraStream(null); }
    if (screenStreamRef.current) { screenStreamRef.current.getTracks().forEach(t => t.stop()); screenStreamRef.current = null; setScreenStream(null); }
    if (recorderRef.current) { if (recorderRef.current.state !== 'inactive') recorderRef.current.stop(); recorderRef.current = null; }
    setRecording(false); setRecordingSeconds(0);
    attachedStreamsRef.current.clear();
    if (rawStreamRef.current) { rawStreamRef.current.getTracks().forEach(t => t.stop()); rawStreamRef.current = null; }
    if (voiceFxRef.current) { voiceFxRef.current.close(); voiceFxRef.current = null; }
    for (const timer of Object.values(typingTimersRef.current)) clearTimeout(timer);
    typingTimersRef.current = {};
    setTypingUsers([]);
    if (remoteAudioRef.current) { remoteAudioRef.current.srcObject = null; remoteAudioRef.current.muted = false; }
    if (boostRef.current) { boostRef.current.close(); boostRef.current = null; }
    remoteMediaStreamsRef.current.clear();
    remoteScreenStreamsRef.current.clear();
    setRemoteStreams({});
    setRemoteScreenStreams({});
    setMessages([]);
    setMuted(false); setSeconds(0);
  }

  function finishCall(notify = true, message = 'Call ended') {
    const current = callRef.current;
    if (notify && current) {
      socketRef.current?.emit(current.phase === 'incoming' ? 'call:reject' : 'call:end', { callId: current.callId });
    }
    incomingRingtone.stop();
    cleanupMedia();
    saveReloadState(null);
    setCall(null); setStatus(message);
  }

  function sendTyping(isTyping) {
    const current = callRef.current;
    if (!current || current.phase === 'incoming') return;
    socketRef.current?.emit('chat:typing', { callId: current.callId, typing: !!isTyping });
  }

  function sendChat(text) {
    const current = callRef.current;
    const clean = String(text || '').trim();
    if (!current || !clean) return;
    socketRef.current?.emit('chat:message', { callId: current.callId, text: clean });
  }

  // Auto-connect the call socket whenever a signed-in profile appears, and
  // reconnect it if the live socket drops (server restart, network change).
  useEffect(() => {
    const clean = (profile?.display_name || user?.email?.split('@')[0] || '').trim();
    if (!user || !clean) return;
    setName(clean);
    if (socketRef.current?.connected) return;
    const socket = connectSocket();
    socketRef.current = socket;
    requestNotificationPermission();
    socket.on('connect', () => {
      socket.emit('user:join', { name: clean, device });
      setJoined(true); setStatus('You are online');
      // Reload recovery: rejoin a call that was live before the refresh. The
      // server keeps the seat open for a grace window; the other side answers
      // our fresh WebRTC offer, so audio resumes without a hang-up.
      const saved = readReloadState();
      if (saved) {
        // Recreate the local call view right away; the server kept our seat.
        setCall({
          callId: saved.callId,
          phase: 'connecting',
          participants: [clean, saved.inviter].filter(Boolean),
          inviter: saved.inviter || null,
          mediaType: saved.mediaType || 'audio'
        });
        socket.emit('call:rejoin', { callId: saved.callId });
        setStatus('Restoring your call…');
      }
    });
    socket.on('connect_error', () => setStatus('Cannot connect to server. Start the backend first.'));
    socket.on('disconnect', () => setStatus('Reconnecting…'));
  }, [user, profile?.display_name, device]);

  async function logout() {
    finishCall(false, 'You are offline');
    socketRef.current?.disconnect(); socketRef.current = null;
    setJoined(false); setUsers([]);
    await authLogout();
  }

  function startCall(to, mediaType = 'audio') {
    if (call) return;
    const callId = crypto.randomUUID();
    setSeconds(0);
    setMessages([]);
    setCall({ callId, phase: 'calling', participants: [name, to], mediaType });
    setStatus(`Calling ${to}…`);
    socketRef.current.emit('call:request', { to, callId, callType: mediaType });
  }

  async function acceptCall() {
    const current = callRef.current;
    if (!current) return;
    try {
      // Ask for microphone permission as part of the user's Accept click.
      await ensureStream();
      socketRef.current.emit('call:accept', { callId: current.callId });
      setCall(c => c ? { ...c, phase: 'connecting' } : c);
      setStatus(`Connecting to ${current.inviter || current.participants[1]}…`);
    } catch (e) { alert(`Microphone permission is required: ${e.message}`); finishCall(true, 'Call not connected'); }
  }

  function inviteToCall(to) {
    const current = callRef.current;
    if (!current || !to || current.participants.includes(to)) return;
    socketRef.current?.emit('call:invite', { callId: current.callId, to });
    setStatus(`Inviting ${to}…`);
  }

  function openDmChat(peer) {
    dmPeerRef.current = peer || null;
    setDmReplyTo(null);
    if (!peer) return;
    setDmReactions(loadReactions());
    const local = pruneExpired(loadThreads()[peer] || []);
    setDmMessages(mergeConversationItems(local, getCallEvents(), name, peer));
    // Announce "opened" so the sender's messages flip to Seen right away.
    const readAt = new Date().toISOString();
    socketRef.current?.emit('dm:read', { from: peer });
    dmReadAtRef.current[peer] = readAt;
    fetchDmThread(peer)
      .then((messages) => {
        const stored = loadThreads()[peer] || [];
        // Merge server history with anything sent/received while offline.
        const seen = new Set(messages.map((m) => `${m.from}|${m.text}|${m.createdAt}`));
        const missing = stored.filter((m) => !seen.has(`${m.from}|${m.text}|${m.createdAt}`));
        const merged = pruneExpired([...messages, ...missing]);
        saveThread(peer, merged);
        setDmMessages(mergeConversationItems(merged, getCallEvents(), name, peer));
      })
      .catch(() => {});
  }

  function sendDm(text, replyTo) {
    const peer = dmPeerRef.current;
    const clean = String(text || '').trim();
    if (!peer || !clean) return;
    const message = withMessageId({ from: name, to: peer, text: clean, createdAt: new Date().toISOString() });
    if (replyTo?.id) message.replyTo = { id: replyTo.id, senderName: replyTo.senderName, text: replyTo.text };
    socketRef.current?.emit('dm:send', { to: peer, text: clean, replyTo: message.replyTo });
    persistDm(peer, (prev) => pruneExpired([...prev, message]));
    setDmReplyTo(null);
  }

  function toggleHeart(message) {
    const peer = dmPeerRef.current;
    if (!peer || !message?.id) return;
    const isMine = message.from === name;
    if (message.reaction && !isMine) return; // only the sender can un-heart their own message
    const nextAt = message.reaction ? null : new Date().toISOString();
    saveReaction(peer, message.id, nextAt);
    persistDm(peer, (prev) => applyReaction(prev, message.id, nextAt));
    setDmReactions(loadReactions());
    if (nextAt) setHeartBurst({ messageId: message.id, at: nextAt });
    socketRef.current?.emit('dm:reaction', { to: peer, messageId: message.id, reaction: nextAt ? 'heart' : null });
  }

  function startReply(message) {
    if (!message || message.type === 'call-event') return;
    setDmReplyTo({ id: message.id, senderName: message.from === name ? 'You' : message.from, text: message.text });
  }

  function cancelReply() {
    setDmReplyTo(null);
  }

  function toggleMute() {
    const next = !muted;
    (rawStreamRef.current || streamRef.current)?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  }

  // The one video track we send (screen share wins over camera), or null.
  function currentVideoTrack() {
    return screenStreamRef.current?.getVideoTracks()[0] || cameraStreamRef.current?.getVideoTracks()[0] || null;
  }

  function currentVideoKind() {
    if (screenStreamRef.current) return 'screen';
    if (cameraStreamRef.current) return 'camera';
    return 'none';
  }

  // Push a video track into every live peer connection. Reuses an existing
  // video sender (no renegotiation needed); otherwise adds one and re-offers.
  function applyVideoTrackToPeers(track) {
    const videoKind = currentVideoKind();
    for (const [peerName, peer] of peersRef.current.entries()) {
      const pc = peer.pc;
      if (!pc) continue;
      const senders = pc.getSenders();
      const videoSender = senders.find((s) => s.track?.kind === 'video');
      if (videoSender) {
        videoSender.replaceTrack(track);
        socketRef.current?.emit('webrtc:video-kind', { to: peerName, callId: callRef.current?.callId, videoKind });
        continue;
      }
      const freeSender = senders.find((s) => !s.track);
      if (freeSender) {
        freeSender.replaceTrack(track);
        socketRef.current?.emit('webrtc:video-kind', { to: peerName, callId: callRef.current?.callId, videoKind });
        continue;
      }
      if (!track) continue;
      pc.addTrack(track, streamRef.current || new MediaStream([track]));
      renegotiatePeer(peerName, pc);
    }
  }

  async function renegotiatePeer(peerName, pc) {
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current?.emit('webrtc:offer', { to: peerName, callId: callRef.current?.callId, offer: pc.localDescription, videoKind: currentVideoKind() });
    } catch (e) {
      console.warn('Video renegotiation failed:', e.message);
    }
  }

  async function toggleCamera() {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(t => t.stop());
      cameraStreamRef.current = null;
      setCameraStream(null);
      applyVideoTrackToPeers(currentVideoTrack());
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      cameraStreamRef.current = s;
      setCameraStream(s);
      s.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (cameraStreamRef.current === s) {
          cameraStreamRef.current = null;
          setCameraStream(null);
          applyVideoTrackToPeers(currentVideoTrack());
        }
      });
      applyVideoTrackToPeers(s.getVideoTracks()[0] || null);
      setStatus('Camera on');
    } catch (e) {
      setStatus(`Camera unavailable: ${e.message}`);
    }
  }

  async function toggleScreenShare() {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
      setScreenStream(null);
      applyVideoTrackToPeers(currentVideoTrack());
      setStatus('Screen share stopped');
      return;
    }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = s;
      setScreenStream(s);
      s.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (screenStreamRef.current === s) {
          screenStreamRef.current = null;
          setScreenStream(null);
          applyVideoTrackToPeers(currentVideoTrack());
        }
      });
      applyVideoTrackToPeers(s.getVideoTracks()[0] || null);
      setStatus('Sharing your screen');
    } catch (e) {
      setStatus('Screen share was cancelled or is unavailable.');
    }
  }

  async function toggleRecording() {
    if (recorderRef.current) {
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder.state !== 'inactive') recorder.stop();
      return;
    }
    if (!callRef.current) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();
      const connectSource = (stream) => {
        try { ctx.createMediaStreamSource(stream).connect(dest); } catch { /* stream already closed */ }
      };
      connectSource(rawStreamRef.current);
      Object.values(remoteStreamsRef.current).forEach(connectSource);
      const videoTracks = screenStreamRef.current?.getVideoTracks() || [];
      const mixed = new MediaStream([...dest.stream.getAudioTracks(), ...videoTracks]);
      const recorder = new MediaRecorder(mixed);
      recordChunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) recordChunksRef.current.push(e.data); };
      recorder.onstop = () => {
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        recordChunksRef.current = [];
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `wave-call-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setStatus('Recording saved to your downloads.');
        recordCtxRef.current?.close().catch(() => { });
        recordCtxRef.current = null;
      };
      recorder.start(1000);
      recorderRef.current = recorder;
      recordCtxRef.current = ctx;
      setRecording(true);
      setStatus('Recording started');
    } catch (e) {
      recordCtxRef.current?.close().catch(() => { });
      recordCtxRef.current = null;
      setStatus(`Recording is not available: ${e.message}`);
    }
  }

  const value = {
    name, setName, device, joined, users, status, call, muted, seconds, history, messages, volume, voice,
    denoise, typingUsers, activeSpeakers, remoteStreams, remoteScreenStreams, remoteAudioRef, SERVER_URL,
    cameraStream, screenStream, recording, recordingSeconds, dmMessages,
    dmReplyTo, dmReactions, heartBurst, usersReadAt,
    messageStatus, startReply, cancelReply, toggleHeart,
    logout, startCall, acceptCall, finishCall, toggleMute, setVolume, setVoice, setDenoise,
    sendChat, sendTyping, inviteToCall, toggleCamera, toggleScreenShare, toggleRecording,
    openDmChat, sendDm
  };

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error('useCall must be used inside CallProvider');
  return ctx;
}
