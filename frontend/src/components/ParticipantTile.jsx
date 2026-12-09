import { useCall } from '../context/CallContext.jsx';
import { initials } from '../utils/format.js';

export default function ParticipantTile({ peer, stream }) {
  const { name } = useCall();
  const isMe = peer === name;
  return (
    <div className={`tile ${stream ? 'live' : ''}`}>
      <div className="avatar giant small">{initials(peer)}</div>
      <p className="tile-name">{isMe ? 'You' : peer}</p>
      {isMe && <p className="tile-status">Talking</p>}
      {!isMe && (stream ? <p className="tile-status">Connected</p> : <p className="tile-status">Connecting…</p>)}
      {!isMe && stream && (
        <audio ref={el => { if (el) el.srcObject = stream; }} autoPlay playsInline />
      )}
    </div>
  );
}
