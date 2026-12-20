// Sound, the game's core (review finding 4): the Lullaby's song is positional (it comes from
// where it is), audible from about 40 m, and a second, out-of-tune voice joins it as it starts
// hunting, so the warning comes before it is on you. The death clips (ElevenLabs, sounds/) play
// when it eats you. Everything waits for the first click (browsers need one).
//
//   const A = createAudio();  A.start()  (from a click)
//   A.update(listener: {x, y, z, fx, fy, fz}, monster: {x, z, menace})
//   A.eaten()      the scream, the bites, the swallow
//   A.step(loud)   a footstep (0..1)

const MEL = [[64,1],[67,1],[69,1],[67,1],[64,2],[62,2],[60,1],[62,1],[64,1],[62,1],[57,3],[0,1],[59,1],[60,1],[62,1],[64,1],[67,2],[64,1],[62,1],[64,4],[0,2]];
const BEAT = 0.62;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createAudio() {
  let ac = null, songIn, songOut, pan, lp, sfx, sched, next = 0, idx = 0, menace = 0;
  const buf = {};
  const A = { on: false };

  const voice = (m, t, d, detune, vol) => {
    const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = detune;
    lfo.frequency.value = 4.5; lg.gain.value = 4 + Math.abs(detune) * 0.1; lfo.connect(lg); lg.connect(o.detune);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0008, t + d * BEAT * 1.6);
    o.connect(g); g.connect(songIn);
    o.start(t); lfo.start(t); o.stop(t + d * BEAT * 1.7); lfo.stop(t + d * BEAT * 1.7);
  };

  A.start = () => {
    if (ac) { ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    songIn = ac.createGain(); lp = ac.createBiquadFilter(); songOut = ac.createGain();
    const dl = ac.createDelay(), fb = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 1400; dl.delayTime.value = 0.37; fb.gain.value = 0.4; songOut.gain.value = 0;
    songIn.connect(lp); lp.connect(songOut); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(songOut);
    pan = ac.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0;
    songOut.connect(pan); pan.connect(ac.destination);
    sfx = ac.createDynamicsCompressor(); sfx.threshold.value = -12; sfx.ratio.value = 12; sfx.connect(ac.destination);
    next = ac.currentTime + 0.2;
    sched = setInterval(() => {
      while (next < ac.currentTime + 0.6) {
        const [m, d] = MEL[idx % MEL.length];
        if (m) {
          voice(m, next, d, 0, 0.16);
          if (menace > 0.05) voice(m, next + menace * 0.05, d, menace * 110 * (idx % 2 ? 1 : -1), 0.05 + menace * 0.08);
        }
        next += d * BEAT; idx++;
      }
    }, 120);
    for (const n of ['scream', 'bite', 'chew', 'tear', 'swallow']) for (let k = 1; k <= 4; k++) {
      fetch(`sounds/ly-${n}-${k}.mp3`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b))
        .then((a) => (buf[n] = buf[n] || []).push(a)).catch(() => {});
    }
    A.on = true;
  };

  A.update = (L, M) => {
    if (!ac) return;
    const now = ac.currentTime, dist = Math.hypot(M.x - L.x, M.z - L.z);
    menace = Math.max(M.menace, Math.max(0, (12 - dist) / 12) * 0.6);     // close is wrong, whatever it's doing
    const listening = M.mode === 'listen';                                 // the sudden quiet
    const vol = listening ? 0.02 : Math.max(0, Math.min(0.9, (40 - dist) / 40)) * (0.35 + menace * 0.65);
    songOut.gain.setTargetAtTime(vol, now, listening ? 0.08 : 0.4);
    lp.frequency.setTargetAtTime(700 + (1 - Math.min(1, dist / 40)) * 2600, now, 0.3);
    const set = (p, k, v) => (p[k] ? p[k].setValueAtTime(v, now) : null);
    if (pan.positionX) { set(pan, 'positionX', M.x); set(pan, 'positionY', 2.4); set(pan, 'positionZ', M.z); } else pan.setPosition(M.x, 2.4, M.z);
    const l = ac.listener;
    if (l.positionX) {
      set(l, 'positionX', L.x); set(l, 'positionY', L.y); set(l, 'positionZ', L.z);
      set(l, 'forwardX', L.fx); set(l, 'forwardY', L.fy); set(l, 'forwardZ', L.fz);
      set(l, 'upX', 0); set(l, 'upY', 1); set(l, 'upZ', 0);
    } else { l.setPosition(L.x, L.y, L.z); l.setOrientation(L.fx, L.fy, L.fz, 0, 1, 0); }
  };

  const clip = (name, t, gain, cut) => {
    const takes = buf[name]; if (!takes || !takes.length) return;
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = takes[Math.floor(Math.random() * takes.length)];
    g.gain.setValueAtTime(gain, t);
    if (cut) { g.gain.setValueAtTime(gain, t + cut - 0.03); g.gain.linearRampToValueAtTime(0, t + cut); }
    s.connect(g); g.connect(sfx); s.start(t); if (cut) s.stop(t + cut + 0.05);
  };
  A.eaten = () => {
    if (!ac) return;
    const t = ac.currentTime;
    clip('scream', t + 0.05, 0.55, 0.62); clip('bite', t + 0.66, 1.3); clip('tear', t + 0.95, 1.6);
    clip('chew', t + 1.15, 1.3, 1.2); clip('bite', t + 1.7, 0.9); clip('swallow', t + 2.1, 1.4);
  };

  // a footstep: a short filtered tap, louder when sprinting
  A.step = (loud) => {
    if (!ac) return;
    const t = ac.currentTime, n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * 0.08, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    n.buffer = b;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + loud * 900;
    const g = ac.createGain(); g.gain.value = 0.05 + loud * 0.2;
    n.connect(f); f.connect(g); g.connect(sfx); n.start(t);
  };
  A.stop = () => clearInterval(sched);
  return A;
}
