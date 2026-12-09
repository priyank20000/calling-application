import { useState } from 'react';
import { Phone, PhoneCall, Clock3, Headphones, LogOut, MessageCircle, Smartphone, Monitor, Tablet, Users, History, Wifi } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';
import { initials, formatTime } from '../utils/format.js';
import { deviceLabel } from '../services/socket.js';
import ActiveCall from '../components/ActiveCall.jsx';
import CallHistoryChat from '../components/CallHistoryChat.jsx';

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };

export default function Calls() {
  const { name, device, users, status, call, history, remoteAudioRef, logout, startCall } = useCall();
  const [openChat, setOpenChat] = useState(null);
  const [mobileTab, setMobileTab] = useState('people');
  const MyDeviceIcon = DEVICE_ICONS[device] || Monitor;

  const historyList = (
    <aside className={`history-panel ${mobileTab === 'recents' ? 'mobile-visible' : ''}`}>
      <h3>Recent calls</h3>
      {history.length === 0
        ? <div className="history-empty"><PhoneCall size={21} /><p>No recent calls</p><span>Your call history will appear here.</span></div>
        : history.map(item => {
          const others = item.participants?.length ? item.participants.filter(p => p !== name).join(', ') : (item.caller === name ? item.receiver : item.caller);
          return (
            <div className="history-item" key={item._id || item.callId}>
              <div className="history-avatar">{initials(others)}</div>
              <div className="history-detail">
                <strong>{others}</strong>
                <span>{item.status} · {item.durationSeconds ? formatTime(item.durationSeconds) : '0:00'}</span>
              </div>
              <button className="call-icon" title="View chat" onClick={() => setOpenChat(item)}><MessageCircle size={15} /></button>
            </div>
          );
        })}
    </aside>
  );

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark small"><Headphones size={19} /></span><span>wave<span className="pink">.</span></span></div>
        <div className="profile-chip">
          <span className="online-dot" />{name}
          <span className="device-tag"><MyDeviceIcon size={13} /> {deviceLabel(device)}</span>
          <button title="Log out" onClick={logout}><LogOut size={16} /></button>
        </div>
      </header>

      <div className="layout">
        <aside className={`sidebar ${mobileTab === 'people' ? 'mobile-visible' : ''}`}>
          <div className="side-heading"><div><h2>Messages</h2><p>Choose someone to call</p></div><span className="count">{users.length} online</span></div>
          <div className="search-placeholder">Your people</div>
          <div className="people-list">
            {users.length === 0 && <div className="empty-small"><Wifi size={22} /><p>No one else is online yet.</p><span>Invite a friend to join wave, and they will show up here.</span></div>}
            {users.map(user => {
              const Icon = DEVICE_ICONS[user.device] || Monitor;
              return (
                <div className="person" key={user.name}>
                  <div className="avatar">{initials(user.name)}<i /></div>
                  <div className="person-info">
                    <strong>{user.name}</strong>
                    <span className="device-tag"><Icon size={12} /> {deviceLabel(user.device)} · Active now</span>
                  </div>
                  <button className="call-icon" title={`Call ${user.name}`} onClick={() => startCall(user.name)} disabled={!!call}><Phone size={18} /></button>
                </div>
              );
            })}
          </div>
          <div className="sidebar-bottom"><span className="online-dot" /> Your account is online</div>
        </aside>

        <section className="main-panel">
          {!call
            ? <div className="welcome">
              <div className="hero-orb"><Headphones size={42} /></div>
              <h1>Hear from your people.</h1>
              <p>Select someone to start a private voice call, or invite up to 5 people into a group call.</p>
              <div className="status-pill"><span className="online-dot" />{status}</div>
            </div>
            : <ActiveCall users={users} />}
          <audio id="remote-audio" ref={remoteAudioRef} autoPlay playsInline />
          {!call && <div className="bottom-hint"><Clock3 size={14} /> Calls use your microphone. Allow access when prompted.</div>}
        </section>

        {historyList}
      </div>

      {openChat && <CallHistoryChat call={openChat} onClose={() => setOpenChat(null)} />}

      <nav className="bottom-nav">
        <button className={mobileTab === 'people' ? 'active' : ''} onClick={() => setMobileTab('people')}>
          <Users size={21} /> People
        </button>
        <button onClick={() => startCallFromWelcome(mobileTab, setMobileTab)} className="welcome-tab">
          <Phone size={21} /> Calls
        </button>
        <button className={mobileTab === 'recents' ? 'active' : ''} onClick={() => setMobileTab('recents')}>
          <History size={21} /> Recents
        </button>
      </nav>
    </main>
  );
}

// The Calls tab shows the welcome dialer: clear the recents tab and let the
// main panel take over on mobile.
function startCallFromWelcome(tab, setTab) {
  if (tab !== 'people') setTab('people');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
