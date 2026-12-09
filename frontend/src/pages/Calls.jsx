import { Phone, PhoneCall, Clock3, Wifi, Headphones, LogOut } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';
import { initials } from '../utils/format.js';
import ActiveCall from '../components/ActiveCall.jsx';

export default function Calls() {
  const { name, users, status, call, history, remoteAudioRef, logout, startCall } = useCall();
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
            <ActiveCall/>}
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
