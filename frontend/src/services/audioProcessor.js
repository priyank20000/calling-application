// Real-time voice processing for the outgoing microphone stream.
// An AudioWorklet applies granular pitch shifting (voice changer) plus a
// simple spectral noise gate that suppresses steady background noise before
// the audio is sent over WebRTC.

const WORKLET_CODE = `
class VoiceFxProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'pitch', defaultValue: 1, minValue: 0.5, maxValue: 2, automationRate: 'k-rate' },
      { name: 'denoise', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' }
    ];
  }
  constructor() {
    super();
    this.grain = 2048;
    this.bufSize = 8192;
    this.buf = new Float32Array(this.bufSize);
    this.writeIdx = 0;
    this.d = 0;
    // Noise-gate state: tracks the rolling signal level and a slowly
    // adapting noise floor so steady hums/fans get gated, speech passes.
    this.envelope = 0;
    this.noiseFloor = 0.001;
    this.gate = 1;
  }
  process(inputs, outputs, params) {
    const input = inputs[0];
    const out = outputs[0][0];
    if (!input || !input[0]) { out.fill(0); return true; }
    const inp = input[0];
    const r = params.pitch[0];
    const dn = params.denoise[0] > 0.5;
    const grain = this.grain, buf = this.buf, bufSize = this.bufSize, half = grain / 2;
    let d = this.d;
    for (let i = 0; i < out.length; i++) {
      let s = inp[i];

      if (dn) {
        const abs = Math.abs(s);
        // Fast attack, slow release level follower.
        this.envelope += (abs - this.envelope) * (abs > this.envelope ? 0.4 : 0.02);
        // Noise floor creeps up on quiet frames, drops fast on loud ones.
        if (this.envelope < this.noiseFloor * 2) this.noiseFloor += (this.envelope - this.noiseFloor) * 0.005;
        else this.noiseFloor *= 0.9995;
        const threshold = Math.max(this.noiseFloor * 3.2, 0.004);
        const target = this.envelope > threshold ? 1 : 0;
        this.gate += (target - this.gate) * (target > this.gate ? 0.5 : 0.06);
        s *= this.gate;
      }

      buf[this.writeIdx] = s;
      const d2 = d < half ? d + half : d - half;
      const iA = ((this.writeIdx - Math.floor(d)) % bufSize + bufSize) % bufSize;
      const iB = ((this.writeIdx - Math.floor(d2)) % bufSize + bufSize) % bufSize;
      const wA = Math.sin(Math.PI * (d / grain));
      const wB = Math.sin(Math.PI * (d2 / grain));
      const mix = wA + wB;
      out[i] = mix > 0 ? (buf[iA] * wA + buf[iB] * wB) / mix : 0;
      d += 1 - r;
      if (d < 0) d += grain; else if (d >= grain) d -= grain;
      this.writeIdx = (this.writeIdx + 1) % bufSize;
    }
    this.d = d;
    return true;
  }
}
registerProcessor('voice-fx', VoiceFxProcessor);
`;

const workletUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }));

export const VOICES = [
  { id: 'natural', label: 'Natural', ratio: 1 },
  { id: 'female', label: 'Female', ratio: 1.3 },
  { id: 'male', label: 'Male', ratio: 0.78 }
];

export function voiceRatio(id) {
  return VOICES.find(v => v.id === id)?.ratio ?? 1;
}

export async function createVoiceStream(rawStream) {
  const ctx = new AudioContext();
  try {
    await ctx.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(ctx, 'voice-fx', { outputChannelCount: [1] });
    const source = ctx.createMediaStreamSource(rawStream);
    const dest = ctx.createMediaStreamDestination();
    source.connect(node);
    node.connect(dest);
    if (ctx.state === 'suspended') await ctx.resume();
    return {
      stream: dest.stream,
      setRatio(ratio) { node.parameters.get('pitch').value = ratio; },
      setDenoise(on) { node.parameters.get('denoise').value = on ? 1 : 0; },
      close() { return ctx.close().catch(() => {}); }
    };
  } catch (err) {
    await ctx.close().catch(() => {});
    throw err;
  }
}

// Web Audio gain stage lets call playback go from silent up to 200%.
export function createVolumeBoost(volumePercent) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const gain = ctx.createGain();
  gain.gain.value = volumePercent / 100;
  gain.connect(ctx.destination);
  return {
    ctx,
    gain,
    setVolume(percent) { gain.gain.value = percent / 100; },
    attach(stream) {
      const source = ctx.createMediaStreamSource(stream);
      source.connect(gain);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    close() { return ctx.close().catch(() => {}); }
  };
}

export function createVolumeDetector(stream, onSpeaking) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx || !stream?.getAudioTracks().length) return () => {};

  try {
    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.75;
    const samples = new Uint8Array(analyser.fftSize);
    let speaking = false;
    let frame = 0;

    source.connect(analyser);

    const detect = () => {
      analyser.getByteTimeDomainData(samples);
      let total = 0;
      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        total += normalized * normalized;
      }
      const rms = Math.sqrt(total / samples.length);
      const nextSpeaking = speaking ? rms > 0.022 : rms > 0.04;
      if (nextSpeaking !== speaking) {
        speaking = nextSpeaking;
        onSpeaking(speaking);
      }
      frame = requestAnimationFrame(detect);
    };

    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    frame = requestAnimationFrame(detect);

    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      analyser.disconnect();
      if (speaking) onSpeaking(false);
      ctx.close().catch(() => {});
    };
  } catch {
    return () => {};
  }
}
