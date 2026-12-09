// Incoming-call alerts: a synthesized ringtone (no audio files needed) and a
// browser notification so the receiver knows about the call even when the
// tab is in the background.

let ctx = null;
let loopTimer = null;

function ensureCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

function playDoublePulse(audioCtx, at) {
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.16, at + 0.04);
  gain.gain.setValueAtTime(0.16, at + 0.32);
  gain.gain.linearRampToValueAtTime(0, at + 0.38);
  gain.connect(audioCtx.destination);
  for (const freq of [440, 480]) {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.connect(gain);
    osc.start(at);
    osc.stop(at + 0.4);
  }
}

// Classic cadence: two quick pulses, then a pause, repeating.
export const incomingRingtone = {
  start() {
    try {
      const audioCtx = ensureCtx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      if (loopTimer) return;
      playDoublePulse(audioCtx, audioCtx.currentTime + 0.01);
      playDoublePulse(audioCtx, audioCtx.currentTime + 0.55);
      loopTimer = setInterval(() => {
        const now = ensureCtx().currentTime;
        playDoublePulse(audioCtx, now + 0.01);
        playDoublePulse(audioCtx, now + 0.55);
      }, 3000);
    } catch { /* audio unavailable; the visual alert still shows */ }
  },
  stop() {
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
  }
};

export function requestNotificationPermission() {
  try {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } catch { /* notifications unsupported */ }
}

export function showIncomingNotification(from) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const notification = new Notification(`Incoming call from ${from}`, {
      body: 'wave voice call — tap to answer',
      tag: 'wave-incoming-call'
    });
    notification.onclick = () => { window.focus(); notification.close(); };
  } catch { /* notifications unsupported */ }
}
