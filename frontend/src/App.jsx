import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Phone, PhoneCall, PhoneOff, Mic, MicOff, Volume2, Clock3, Wifi, UserRound, Headphones, LogOut } from 'lucide-react';

const SERVER = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';
const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];

function initials(name='?') { return name.slice(0, 2).toUpperCase(); }
function formatTime(total) {
  const m = Math.floor(total / 60).toString().padStart(2, '0');
  const s = (total % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function App() {
  const [name, setName] = useState('');
  const [joined, setJoined] = useState(false);
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState('Connect with someone');
  const [call, setCall] = useState(null);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [history, setHistory] = useState([]);
  const socketRef = useRef(null);
  const peerRef = useRef(null);
  const streamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const callRef = useRef(null);
  const pendingCandidates = useRef([]);

  useEffect(() => { callRef.current = call; }, [call]);

  useEffect(() => {
    if (!call || call.phase !== 'active') return;
    const timer = setInterval(() => setSeconds(v => v + 1), 1000);
    return () => clearInterval(timer);
  }, [call?.phase]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !joined) return;
    const refresh = () => fetch(`${SERVER}/api/calls/${encodeURIComponent(name)}`).then(r => r.json()).then(setHistory).catch(() => {});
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
        const stream = await getMicrophone();
        streamRef.current = stream;
        const pc = createPeer(current.peer, callId);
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
        const stream = streamRef.current || await getMicrophone();
        streamRef.current = stream;
        const pc = createPeer(from, callId);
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

  function createPeer(peerName, callId) {
    const socket = socketRef.current;
    const pc = new RTCPeerConnection({ iceServers });
    peerRef.current = pc;
    pc.onicecandidate = e => {
      if (e.candidate) socket.emit('webrtc:ice', { to: peerName, callId, candidate: e.candidate });
    };
    pc.ontrack = e => {
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = e.streams[0];
        remoteAudioRef.current.play().catch(() => {});
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setCall(c => c?.callId === callId ? { ...c, phase: 'active' } : c);
        setStatus(`Connected with ${peerName}`);
      } else if (['failed', 'disconnected'].includes(pc.connectionState)) {
        setStatus('Connection interrupted. You can try calling again.');
      }
    };
    return pc;
  }

  async function getMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access requires localhost or HTTPS.');
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  }

  function cleanupMedia() {
    if (peerRef.current) { peerRef.current.ontrack = null; peerRef.current.close(); peerRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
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
    const socket = io(SERVER);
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
    streamRef.current?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMuted(next);
  }

  if (!joined) return (
    <main className="login-screen">
      <section className="login-card">
        <div className="brand-mark"><Headphones size={28}/></div>
        <div className="wordmark">wave<span>.</span></div>
        <p className="muted">Voice calls, made simple.</p>
        <label className="field-label" htmlFor="username">Your username</label>
        <input id="username" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && join()} placeholder="e.g. priyank" maxLength={24}/>
        <button className="primary full" onClick={join}>Continue <Phone size={17}/></button>
        <p className="tiny-note">Open this app in two browser tabs and sign in with different usernames to test a call.</p>
        <p className="status-line">{status}</p>
      </section>
    </main>
  );

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark small"><Headphones size={19}/></span><span>wave<span className="pink">.</span></span></div>
        <div className="profile-chip"><span className="online-dot"/>{name}<button title="Log out" onClick={logout}><LogOut size={16}/></button></div>
      </header>
      <div className="layout">
        <aside className="sidebar">
          <div className="side-heading"><div><h2>Messages</h2><p>Choose someone to call</p></div><span className="count">{users.length} online</span></div>
          <div className="search-placeholder">Your people</div>
          <div className="people-list">
            {users.length === 0 && <div className="empty-small"><Wifi size={22}/><p>No one else is online yet.</p><span>Open another tab and sign in as a different user.</span></div>}
            {users.map(user => <div className="person" key={user}><div className="avatar">{initials(user)}<i/></div><div className="person-info"><strong>{user}</strong><span>Active now</span></div><button className="call-icon" title={`Call ${user}`} onClick={() => startCall(user)} disabled={!!call}><Phone size={18}/></button></div>)}
          </div>
          <div className="sidebar-bottom"><span className="online-dot"/> Your account is online</div>
        </aside>
        <section className="main-panel">
          {!call ? <div className="welcome"><div className="hero-orb"><Headphones size={42}/></div><h1>Hear from your people.</h1><p>Select someone from your messages to start a private voice call.</p><div className="status-pill"><span className="online-dot"/>{status}</div></div> :
            <div className="call-stage">
              <div className="call-top-label"><span className="pulse-dot"/>{call.phase === 'active' ? 'VOICE CALL' : call.phase === 'incoming' ? 'INCOMING VOICE CALL' : 'VOICE CALL'}</div>
              <div className="avatar giant">{initials(call.peer)}</div>
              <h1>{call.peer}</h1>
              <p className="call-status">{call.phase === 'active' ? formatTime(seconds) : call.phase === 'incoming' ? 'Incoming call…' : call.phase === 'ringing' ? 'Ringing…' : 'Connecting…'}</p>
              <div className="call-controls">
                {call.phase === 'incoming' ? <>
                  <button className="control reject" onClick={() => finishCall(true, 'Call declined')}><PhoneOff/><span>Decline</span></button>
                  <button className="control accept" onClick={acceptCall}><Phone/><span>Accept</span></button>
                </> : call.phase === 'active' ? <>
                  <button className={`control ${muted ? 'selected' : ''}`} onClick={toggleMute}>{muted ? <MicOff/> : <Mic/>}<span>{muted ? 'Unmute' : 'Mute'}</span></button>
                  <button className="control reject end" onClick={() => finishCall(true)}><PhoneOff/><span>End call</span></button>
                  <button className="control" onClick={() => document.getElementById('remote-audio')?.play().catch(() => {})}><Volume2/><span>Audio</span></button>
                </> : <button className="control reject end" onClick={() => finishCall(true, 'Call cancelled')}><PhoneOff/><span>Cancel</span></button>}
              </div>
            </div>}
          <audio id="remote-audio" ref={remoteAudioRef} autoPlay playsInline/>
          <div className="bottom-hint"><Clock3 size={14}/> Calls use your device microphone. Allow microphone access when prompted.</div>
        </section>
        <aside className="history-panel">
          <h3>Recent calls</h3>
          {history.length === 0 ? <div className="history-empty"><PhoneCall size={21}/><p>No recent calls</p><span>Your call history will appear here.</span></div> : history.map(item => {
            const other = item.caller === name ? item.receiver : item.caller;
            return <div className="history-item" key={item._id}><div className="history-avatar">{initials(other)}</div><div className="history-detail"><strong>{other}</strong><span>{item.status} · {item.durationSeconds || 0}s</span></div><Phone size={15} className="history-phone"/></div>;
          })}
        </aside>
      </div>
    </main>
  );
}
