// Generated sound (WebAudio only, no files). Muted by default; a toggle turns it on.
export function createSound() {
  let ctx = null, master = null, on = false, drone = null;
  const btn = document.createElement('button');
  btn.className = 'sound';
  btn.type = 'button';
  btn.setAttribute('aria-pressed', 'false');
  btn.innerHTML = '<span class="sound__bars" aria-hidden="true"><i></i><i></i><i></i></span><span class="sound__label">Sound off</span>';
  document.body.append(btn);

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    // a quiet airy drone: filtered noise + two detuned sines
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    const ng = ctx.createGain(); ng.gain.value = 0.05;
    noise.connect(lp).connect(ng).connect(master);
    noise.start();
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), og = ctx.createGain();
    o1.frequency.value = 110; o2.frequency.value = 110.7; og.gain.value = 0.025;
    o1.connect(og); o2.connect(og); og.connect(master); o1.start(); o2.start();
    drone = { lp, o1, o2 };
  }

  btn.addEventListener('click', () => {
    if (!ctx) init();
    on = !on;
    ctx.resume();
    master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.2);
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('.sound__label').textContent = on ? 'Sound on' : 'Sound off';
  });

  function env(node, t, a, peak, dec) {
    node.gain.setValueAtTime(0, t);
    node.gain.linearRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function noiseBurst(dur, freq, q, peak) {
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    s.connect(f).connect(g).connect(master);
    env(g, t, 0.003, peak, dur);
    s.start(t);
  }
  function tone(freq, dur, peak, type = 'sine', glide = 0) {
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
    const g = ctx.createGain();
    o.connect(g).connect(master);
    env(g, t, 0.01, peak, dur);
    o.start(t); o.stop(t + dur + 0.1);
  }
  const sfx = {
    click: () => { noiseBurst(0.03, 2400, 3, 0.5); setTimeoutless(() => noiseBurst(0.05, 900, 2, 0.35)); },
    splash: () => noiseBurst(0.6, 700, 0.6, 0.5),
    chime: () => { tone(880, 1.6, 0.12); tone(1320, 1.2, 0.06); },
    thud: () => tone(90, 0.35, 0.5, 'sine', 0.5),
    whoosh: () => noiseBurst(0.8, 400, 0.4, 0.25),
    zap: () => tone(1200, 0.25, 0.08, 'sawtooth', 0.3),
    tick: () => noiseBurst(0.015, 3800, 4, 0.25),
  };
  // tiny scheduler on the audio clock, so sound effects never need setTimeout
  function setTimeoutless(fn) { const s = ctx.createConstantSource(); s.onended = fn; s.start(); s.stop(ctx.currentTime + 0.06); }

  return {
    play(name) { if (on && ctx && sfx[name]) sfx[name](); },
    /** A gentle tie to the scene: the drone brightens with scroll speed. */
    update(vel) { if (on && drone) drone.lp.frequency.setTargetAtTime(380 + Math.min(1500, Math.abs(vel) * 60), ctx.currentTime, 0.2); },
    get on() { return on; },
  };
}
