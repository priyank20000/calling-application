export const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

export async function getMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access requires localhost or HTTPS.');
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false
  });
}

export function createPeerConnection({ socket, peerName, callId, onRemoteStream, onRemoteTrack, onConnected, onInterrupted }) {
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  pc.onicecandidate = e => {
    if (e.candidate) socket.emit('webrtc:ice', { to: peerName, callId, candidate: e.candidate });
  };
  pc.ontrack = e => {
    if (onRemoteTrack) onRemoteTrack(e);
    else onRemoteStream(e.streams[0]);
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') onConnected();
    else if (['failed', 'disconnected'].includes(pc.connectionState)) onInterrupted();
  };
  return pc;
}
