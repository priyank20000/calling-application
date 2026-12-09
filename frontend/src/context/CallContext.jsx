import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { connectSocket, fetchCallHistory, SERVER_URL } from '../services/socket.js';
import { getMicrophone, createPeerConnection } from '../services/webrtc.js';
import { createVoiceStream, voiceRatio, createVolumeBoost } from '../services/audioProcessor.js';

const CallContext = createContext(null);

export function CallProvider({ children }) {
  const [name, setName] = useState('');
  const [joined, setJoined] = useState(false);
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState('Connect with someone');
  const [call, setCall] = useState(null);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [history, setHistory] = useState([]);
  const [volume, setVolume] = useState(100);
  const [voice, setVoice] = useState('natural');

  const socketRef = useRef(null);
  const peerRef = useRef(null);
  const streamRef = useRef(null);
  const rawStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const callRef = useRef(null);
  const pendingCandidates = useRef([]);
  const boostRef = useRef(null);
  const voiceFxRef = useRef(null);
  const voiceSelRef = useRef('natural');

  useEffect(() => { callRef.current = call; }, [call]);

  useEffect(() => {
    voiceSelRef.current = voice;
    voiceFxRef.current?.setRatio(voiceRatio(voice));
  }, [voice]);

  useEffect(() => { boostRef.current?.setVolume(volume); }, [volume]);

  useEffect(() => {
    if (!call || call.phase !== 'active') return;
    const timer = setInterval(() => setSeconds(v => v + 1), 1000);
    return () => clearInterval(timer);
  }, [call?.phase]);

  useEffect(() => {
    if (!joined) return;
    const refresh = () => fetchCallHistory(name).then(setHistory).catch(() => { });
    refresh();
  }, [joined, name, call]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;
    const onUsers = list => setUsers(list.filter(u => u !== name));
    const onIncoming = ({ callId, from }) => {
      if (callRef.current) {
        socket.emit('call:reject', { callId });
        return;
      }
      setSeconds(0);
      setCall({ callId, peer: from, direction: 'incoming', phase: 'incoming' });
      setStatus(`${from} is calling you`);
    };
    const onRinging = ({ to }) => {
      setStatus(`Calling ${to}…`);
      setCall(c => c ? { ...c, phase: 'ringing' } : c);
    };
    const onAccepted = async ({ callId }) => {
      const current = callRef.current;
      if (!current || current.callId !== callId) return;
      try {
        const stream = await prepareStream(await getMicrophone());
        const pc = createPeerConnection({
          socket,
          peerName: current.peer,
          callId,
          onRemoteStream: attachRemoteStream,
          onConnected: () => markConnected(callId, current.peer),
          onInterrupted: () => setStatus('Connection interrupted. You can try calling again.')
        });
        peerRef.current = pc;
        stream.getTracks().forEach(track => pc.addTrack(track, stream));
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', { to: current.peer, callId, offer });
        setCall(c => c ? { ...c, phase: 'connecting' } : c);
      } catch (e) { alert(`Microphone error: ${e.message}`); finishCall(false); }
    };
    const onOffer = async ({ from, callId, offer }) => {
      const current = callRef.current;
      if (!current || current.callId !== callId) return;
      try {
        const stream = streamRef.current || await prepareStream(await getMicrophone());
        const pc = createPeerConnection({
          socket,
          peerName: from,
          callId,
          onRemoteStream: attachRemoteStream,
          onConnected: () => markConnected(callId, from),
          onInterrupted: () => setStatus('Connection interrupted. You can try calling again.')
        });
        peerRef.current = pc;
        stream.getTracks().forEach(track => pc.addTrack(track, stream));
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { to: from, callId, answer });
        for (const candidate of pendingCandidates.current) await pc.addIceCandidate(candidate);
        pendingCandidates.current = [];
      } catch (e) { alert(`Could not connect audio: ${e.message}`); finishCall(false); }
    };
    const onAnswer = async ({ callId, answer }) => {
      if (callRef.current?.callId !== callId || !peerRef.current) return;
      await peerRef.current.setRemoteDescription(new RTCSessionDescription(answer));
      for (const candidate of pendingCandidates.current) await peerRef.current.addIceCandidate(candidate);
      pendingCandidates.current = [];
    };
    const onIce = async ({ callId, candidate }) => {
      if (callRef.current?.callId !== callId || !candidate) return;
      const ice = new RTCIceCandidate(candidate);
      if (peerRef.current?.remoteDescription) await peerRef.current.addIceCandidate(ice);
      else pendingCandidates.current.push(ice);
    };
    const onRejected = () => finishCall(false, 'Call declined');
    const onCancelled = () => finishCall(false, 'Call cancelled');
    const onEnded = () => finishCall(false, 'Call ended');
    const onUnavailable = ({ reason }) => { setStatus(reason); setCall(null); };
    const onReplaced = () => { cleanupMedia(); setJoined(false); setStatus('This account was opened in another tab.'); };
    socket.on('users:update', onUsers);
    socket.on('call:incoming', onIncoming);
    socket.on('call:ringing', onRinging);
    socket.on('call:accepted', onAccepted);
    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice', onIce);
    socket.on('call:rejected', onRejected);
    socket.on('call:cancelled', onCancelled);
    socket.on('call:ended', onEnded);
    socket.on('call:unavailable', onUnavailable);
    socket.on('session:replaced', onReplaced);
    return () => {
      socket.off('users:update', onUsers); socket.off('call:incoming', onIncoming);
      socket.off('call:ringing', onRinging); socket.off('call:accepted', onAccepted);
      socket.off('webrtc:offer', onOffer); socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice', onIce); socket.off('call:rejected', onRejected);
      socket.off('call:cancelled', onCancelled); socket.off('call:ended', onEnded);
      socket.off('call:unavailable', onUnavailable); socket.off('session:replaced', onReplaced);
    };
  }, [joined, name]);

  function markConnected(callId, peerName) {
    setCall(c => c?.callId === callId ? { ...c, phase: 'active' } : c);
    setStatus(`Connected with ${peerName}`);
  }

  function attachRemoteStream(stream) {
    if (!remoteAudioRef.current) return;
    remoteAudioRef.current.srcObject = stream;
    remoteAudioRef.current.play().catch(() => { });
    setupVolumeBoost(stream);
  }

  function setupVolumeBoost(stream) {
    try {
      if (!boostRef.current) boostRef.current = createVolumeBoost(volume);
      boostRef.current.attach(stream);
      // Audio now flows through the Web Audio graph; mute the element to avoid double audio.
      remoteAudioRef.current.muted = true;
    } catch (err) {
      console.warn('Volume boost unavailable:', err.message);
      if (remoteAudioRef.current) remoteAudioRef.current.muted = false;
    }
  }

  // Route the microphone through the pitch-shift worklet so the caller hears the changed voice.
  async function prepareStream(rawStream) {
    rawStreamRef.current = rawStream;
    try {
      const fx = await createVoiceStream(rawStream);
      voiceFxRef.current = fx;
      fx.setRatio(voiceRatio(voiceSelRef.current));
      return fx.stream;
    } catch (err) {
      console.warn('Voice changer unavailable, sending natural voice:', err.message);
      voiceFxRef.current = null;
      return rawStream;
    }
  }

  function cleanupMedia() {
    if (peerRef.current) { peerRef.current.ontrack = null; peerRef.current.close(); peerRef.current = null; }
    if (streamRef.current) streamRef.current = null;
    if (rawStreamRef.current) { rawStreamRef.current.getTracks().forEach(t => t.stop()); rawStreamRef.current = null; }
    if (voiceFxRef.current) { voiceFxRef.current.close(); voiceFxRef.current = null; }
    if (remoteAudioRef.current) { remoteAudioRef.current.srcObject = null; remoteAudioRef.current.muted = false; }
    if (boostRef.current) { boostRef.current.close(); boostRef.current = null; }
    pendingCandidates.current = [];
    setMuted(false); setSeconds(0);
  }

  function finishCall(notify = true, message = 'Call ended') {
    const current = callRef.current;
    if (notify && current) socketRef.current?.emit(current.direction === 'incoming' && current.phase === 'incoming' ? 'call:reject' : 'call:end', { callId: current.callId });
    cleanupMedia();
    setCall(null); setStatus(message);
  }

  function join() {
    const clean = name.trim();
    if (!clean) return;
    const socket = connectSocket();
    socketRef.current = socket;
    socket.on('connect', () => { socket.emit('user:join', clean); setJoined(true); setStatus('You are online'); });
    socket.on('connect_error', () => setStatus('Cannot connect to server. Start the backend first.'));
  }

  function logout() {
    finishCall(false, 'You are offline');
    socketRef.current?.disconnect(); socketRef.current = null;
    setJoined(false); setUsers([]);
  }

  function startCall(to) {
    if (call) return;
    const callId = crypto.randomUUID();
    setSeconds(0);
    setCall({ callId, peer: to, direction: 'outgoing', phase: 'calling' });
    setStatus(`Calling ${to}…`);
    socketRef.current.emit('call:request', { to, callId });
  }

  async function acceptCall() {
    const current = callRef.current;
    if (!current) return;
    try {
      // Ask for microphone permission as part of the user's Accept click.
      const stream = await getMicrophone();
      streamRef.current = stream;
      socketRef.current.emit('call:accept', { callId: current.callId });
      setCall(c => c ? { ...c, phase: 'connecting' } : c);
      setStatus(`Connecting to ${current.peer}…`);
    } catch (e) { alert(`Microphone permission is required: ${e.message}`); finishCall(true, 'Call not connected'); }
  }

  function toggleMute() {
    const next = !muted;
    (rawStreamRef.current || streamRef.current)?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  }

  const value = {
    name, setName, joined, users, status, call, muted, seconds, history, volume, voice,
    remoteAudioRef, SERVER_URL,
    join, logout, startCall, acceptCall, finishCall, toggleMute, setVolume, setVoice
  };

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error('useCall must be used inside CallProvider');
  return ctx;
}
