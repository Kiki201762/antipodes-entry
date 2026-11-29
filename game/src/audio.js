// Every sound in Hollowfall is synthesised here, in the browser, from oscillators and noise: no
// audio files, no requests. A mining thud for each material, a placed-block tap, the long whoosh of
// a gravity turn, the chime of a bloom and the low fall of the void.
export function createAudio() {
  let ctx = null;
  let master = null;

  function ready() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, opts = {}) {
    if (!ready()) return;
    const { type = 'sine', dur = 0.18, gain = 0.3, delay = 0, slide = 0 } = opts;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env);
    env.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(opts = {}) {
    if (!ready()) return;
    const { dur = 0.14, gain = 0.25, freq = 900, delay = 0 } = opts;
    const t = ctx.currentTime + delay;
    const frames = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const env = ctx.createGain();
    env.gain.value = gain;
    src.connect(filter);
    filter.connect(env);
    env.connect(master);
    src.start(t);
  }

  return {
    resume: ready,
    mine(id) {
      noiseBurst({ dur: 0.12, gain: 0.3, freq: 340 });
      tone(id === 6 ? 900 : 150, { type: id === 6 ? 'triangle' : 'sine', dur: 0.1, gain: 0.16, slide: -40 });
    },
    place() {
      noiseBurst({ dur: 0.07, gain: 0.2, freq: 1400 });
      tone(210, { type: 'square', dur: 0.06, gain: 0.06, slide: 60 });
    },
    flip() {
      tone(120, { type: 'sine', dur: 0.5, gain: 0.22, slide: 620 });
      tone(60, { type: 'triangle', dur: 0.55, gain: 0.16, slide: -20 });
    },
    shard() {
      tone(660, { type: 'triangle', dur: 0.22, gain: 0.2 });
      tone(880, { type: 'triangle', dur: 0.24, gain: 0.18, delay: 0.08 });
      tone(1320, { type: 'sine', dur: 0.34, gain: 0.14, delay: 0.16 });
    },
    hurt() {
      tone(220, { type: 'sawtooth', dur: 0.28, gain: 0.16, slide: -140 });
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.5, gain: 0.16, delay: i * 0.13 }));
    },
    lose() {
      [392, 311, 233, 155].forEach((f, i) => tone(f, { type: 'sine', dur: 0.45, gain: 0.18, delay: i * 0.14 }));
    },
    click() {
      tone(520, { type: 'square', dur: 0.05, gain: 0.05 });
    },
  };
}
