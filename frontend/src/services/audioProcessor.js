// Real-time pitch shifting for the outgoing microphone stream.
// A granular two-tap shifter runs in an AudioWorklet so the caller's voice is
// changed before it is sent over WebRTC. Ratios above 1 raise the pitch
// (female), below 1 lower it (male).

const WORKLET_CODE = `
class PitchShiftProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'pitch', defaultValue: 1, minValue: 0.5, maxValue: 2, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    this.grain = 2048;
    this.bufSize = 8192;
    this.buf = new Float32Array(this.bufSize);
    this.writeIdx = 0;
    this.d = 0; // read offset relative to the write head, kept in [0, grain)
  }
  process(inputs, outputs, params) {
    const input = inputs[0];
    const out = outputs[0][0];
    if (!input || !input[0]) { out.fill(0); return true; }
    const inp = input[0];
    const r = params.pitch[0];
    const grain = this.grain, buf = this.buf, bufSize = this.bufSize, half = grain / 2;
    let d = this.d;
    for (let i = 0; i < out.length; i++) {
      buf[this.writeIdx] = inp[i];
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
registerProcessor('pitch-shift', PitchShiftProcessor);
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
    const node = new AudioWorkletNode(ctx, 'pitch-shift', { outputChannelCount: [1] });
    const source = ctx.createMediaStreamSource(rawStream);
    const dest = ctx.createMediaStreamDestination();
    source.connect(node);
    node.connect(dest);
    if (ctx.state === 'suspended') await ctx.resume();
    return {
      stream: dest.stream,
      setRatio(ratio) { node.parameters.get('pitch').value = ratio; },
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
