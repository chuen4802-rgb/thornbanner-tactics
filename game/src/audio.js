// audio.js — every sound is synthesised with WebAudio: sword swipes, bow
// strings, ember crackle, healing chimes and a slow plucked-string loop.
// No audio files, nothing loaded. Starts on first user gesture; M mutes.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let step = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain = 0.12, filterFreq = 1200, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
  }

  const SOUNDS = {
    select: () => tone(660, 0.07, 'triangle', 0.08),
    move: () => { noise(0.09, 0.05, 500); tone(220, 0.08, 'triangle', 0.05, 180); },
    sword: () => { noise(0.16, 0.16, 2600); tone(880, 0.12, 'sawtooth', 0.05, 240); },
    bow: () => { tone(1200, 0.1, 'triangle', 0.1, 500); noise(0.12, 0.07, 3200, 0.03); },
    magic: () => { tone(520, 0.28, 'sine', 0.14, 1040); tone(780, 0.24, 'triangle', 0.08, 1560, 0.05); },
    blast: () => { noise(0.5, 0.3, 300); tone(90, 0.45, 'sine', 0.3, 42); },
    hit: () => { noise(0.12, 0.18, 900); tone(160, 0.14, 'square', 0.08, 90); },
    crit: () => { noise(0.2, 0.24, 1800); tone(1320, 0.22, 'sawtooth', 0.1, 330); },
    miss: () => noise(0.18, 0.08, 3800),
    heal: () => { tone(659, 0.22, 'sine', 0.11); tone(988, 0.3, 'sine', 0.11, null, 0.1); },
    buff: () => { tone(392, 0.2, 'triangle', 0.12); tone(587, 0.26, 'triangle', 0.12, null, 0.09); },
    death: () => tone(300, 0.5, 'triangle', 0.16, 70),
    turn: () => { tone(440, 0.14, 'triangle', 0.1); tone(660, 0.18, 'triangle', 0.1, null, 0.1); },
    victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.14, null, i * 0.16)),
    defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.13, null, i * 0.2)),
    denied: () => tone(180, 0.12, 'square', 0.07, 140),
  };

  // A slow dorian pluck loop, quiet enough to think over.
  const SCALE = [293.7, 349.2, 392.0, 440.0, 523.3, 587.3, 659.3, 783.99];
  const PATTERN = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 3, 2];
  function startMusic() {
    if (!ensure() || musicTimer) return;
    musicTimer = setInterval(() => {
      if (muted) return;
      const note = SCALE[PATTERN[step % PATTERN.length]];
      tone(note, 0.55, 'triangle', 0.045);
      if (step % 8 === 0) tone(note / 2, 1.4, 'sine', 0.05);
      step++;
    }, 460);
  }

  return {
    play(name) { if (!muted && SOUNDS[name]) SOUNDS[name](); },
    startMusic,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
  };
}
