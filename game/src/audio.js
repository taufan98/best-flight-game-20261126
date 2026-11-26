// Sound, synthesised live with WebAudio: no audio files, no network, just an
// engine drone, wind, a chime for a ring and a thud for a touchdown. Everything
// starts on the player's first key or click, as browsers require.
export function createAudio() {
  const state = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    windGain: null,
    muted: false,
    started: false,
  };

  function start() {
    if (state.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      state.ctx = ctx;
      state.master = ctx.createGain();
      state.master.gain.value = 0.5;
      state.master.connect(ctx.destination);

      // Engine: two detuned sawtooths through a low-pass filter.
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.connect(state.master);
      state.engineGain = ctx.createGain();
      state.engineGain.gain.value = 0;
      state.engineGain.connect(filter);
      state.engineOsc = ctx.createOscillator();
      state.engineOsc.type = 'sawtooth';
      state.engineOsc.frequency.value = 62;
      state.engineOsc.connect(state.engineGain);
      state.engineOsc.start();
      state.engineOsc2 = ctx.createOscillator();
      state.engineOsc2.type = 'sawtooth';
      state.engineOsc2.frequency.value = 93;
      state.engineOsc2.connect(state.engineGain);
      state.engineOsc2.start();

      // Wind: looped noise through a band-pass filter.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = 0.6;
      state.windGain = ctx.createGain();
      state.windGain.gain.value = 0;
      noise.connect(band);
      band.connect(state.windGain);
      state.windGain.connect(state.master);
      noise.start();

      state.started = true;
    } catch {
      // No audio on this browser: the game plays silent.
      state.started = false;
    }
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!state.ctx) return;
    const t0 = state.ctx.currentTime + when;
    const osc = state.ctx.createOscillator();
    const gain = state.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(state.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    start,
    get muted() {
      return state.muted;
    },
    toggleMute() {
      state.muted = !state.muted;
      if (state.master) state.master.gain.value = state.muted ? 0 : 0.5;
      return state.muted;
    },
    // Called every frame: the drone follows the throttle, the wind the speed.
    update(throttle, speed, airborne) {
      if (!state.ctx || !state.started) return;
      const t = state.ctx.currentTime;
      state.engineOsc.frequency.setTargetAtTime(58 + throttle * 96, t, 0.1);
      state.engineOsc2.frequency.setTargetAtTime(87 + throttle * 144, t, 0.1);
      state.engineGain.gain.setTargetAtTime(airborne ? 0.05 + throttle * 0.075 : 0.02 + throttle * 0.05, t, 0.15);
      state.windGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.0016), t, 0.2);
    },
    ring() {
      tone(880, 0.5, 'sine', 0.22);
      tone(1318, 0.7, 'sine', 0.18, 0.09);
    },
    deliver() {
      tone(659, 0.4, 'sine', 0.2);
      tone(988, 0.6, 'sine', 0.2, 0.1);
    },
    touchdown() {
      if (!state.ctx) return;
      const t0 = state.ctx.currentTime;
      const osc = state.ctx.createOscillator();
      const gain = state.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, t0);
      osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.25);
      gain.gain.setValueAtTime(0.4, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
      osc.connect(gain);
      gain.connect(state.master);
      osc.start(t0);
      osc.stop(t0 + 0.35);
    },
    crash() {
      tone(70, 0.9, 'sawtooth', 0.3);
      tone(49, 1.2, 'square', 0.2, 0.05);
    },
    warn() {
      tone(1046, 0.12, 'square', 0.08);
    },
  };
}
