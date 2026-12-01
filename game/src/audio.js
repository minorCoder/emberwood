// Sound, synthesised with the Web Audio API only: no audio files, no
// network. Every effect is a short oscillator or noise burst, so the game
// stays silent until the player first interacts (browsers block audio
// before a gesture), and a mute toggle silences it all.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return context;
    }
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, gain, lowpass) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start(now);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    pickup() { tone(660, 0.12, 'sine', 0.16, 990); },
    chop() { noise(0.09, 0.22, 900); tone(180, 0.08, 'triangle', 0.14, 90); },
    craft() { tone(392, 0.1, 'triangle', 0.16); setTimeout(() => tone(523, 0.14, 'triangle', 0.16), 90); },
    fire() { noise(0.5, 0.12, 500); tone(220, 0.4, 'sine', 0.08, 110); },
    eat() { tone(520, 0.08, 'sine', 0.14, 700); setTimeout(() => tone(700, 0.1, 'sine', 0.12), 80); },
    hurt() { tone(160, 0.22, 'sawtooth', 0.18, 70); },
    wolf() { tone(98, 0.7, 'sawtooth', 0.1, 65); },
    dawn() { tone(523, 0.18, 'sine', 0.12); setTimeout(() => tone(659, 0.18, 'sine', 0.12), 140); setTimeout(() => tone(784, 0.3, 'sine', 0.12), 280); },
    over() { tone(330, 0.3, 'triangle', 0.16, 220); setTimeout(() => tone(220, 0.5, 'triangle', 0.16, 110), 260); },
  };
}
