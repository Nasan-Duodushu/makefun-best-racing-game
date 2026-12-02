// Sound, synthesised live with WebAudio — no audio files, nothing fetched.
// The engine is a sawtooth whose pitch follows speed; skids are filtered
// noise; the countdown and the lap chime are short beeps. Silent until the
// first key press, because browsers demand a gesture before sound.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    skidSource = ctx.createBufferSource();
    skidSource.buffer = noise;
    skidSource.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1200;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSource.start();
    return true;
  }

  function beep(freq, seconds, when = 0) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.18, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + seconds + 0.05);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    engine(speedPercent, running) {
      if (!ctx || muted || !engineGain) return;
      const target = running ? 0.05 + speedPercent * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      engineOsc.frequency.setTargetAtTime(55 + speedPercent * 165, ctx.currentTime, 0.08);
    },
    skid(on) {
      if (!ctx || !skidGain) return;
      skidGain.gain.setTargetAtTime(on && !muted ? 0.06 : 0, ctx.currentTime, 0.05);
    },
    beep,
    countBeep(final) { beep(final ? 880 : 440, 0.18); },
    lapChime() { beep(660, 0.12); beep(880, 0.2, 0.12); },
    finishFanfare() { beep(523, 0.15); beep(659, 0.15, 0.15); beep(784, 0.3, 0.3); },
  };
}
