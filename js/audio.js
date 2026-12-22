// Sound, the game's core (review finding 4): the Lullaby's song is positional (it comes from
// where it is), audible from about 40 m, and a second, out-of-tune voice joins it as it starts
// hunting, so the warning comes before it is on you. The death clips (ElevenLabs, sounds/) play
// when it eats you. Everything waits for the first click (browsers need one).
//
//   const A = createAudio();  A.start()  (from a click)
//   A.update(listener: {x, y, z, fx, fy, fz}, monster: {x, z, menace})
//   A.eaten()      the scream, the bites, the swallow
//   A.step(loud)   a footstep (0..1)

const BEAT = 0.62;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// her song, sung (ElevenLabs, sounds/ly-song-*.mp3); A.song(key) picks one, A.sample(key) plays you a little of it.
export const SONGS = { hum: 'Humming', ooh: 'Old folk song', broken: 'Broken voice', box: 'Music box' };
// which one she's on, slot by slot (SLOT seconds each): all four in a random order, then again in another, never the
// same twice running. It follows the town's clock, so everybody hears the same song at the same place in it.
export const SLOT = 40;
export function songAt(slot) {
  const deal = (n) => { const l = Object.keys(SONGS); let r = (Math.abs(n) * 48271 + 11) % 2147483647; for (let i = l.length - 1; i > 0; i--) { r = (r * 16807 + 7) % 2147483647; const k = Math.floor(r / 2147483647 * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; } return l; };
  const n = Math.floor(slot / 4), l = deal(n), last = deal(n - 1)[3], prevFirst = l[0];
  if (prevFirst === last) [l[0], l[1]] = [l[1], l[0]];
  return l[slot - n * 4];
}

export function createAudio() {
  let out = null, master = null, top = null, vol = 1;
  const lastTake = {};
  let ac = null, songIn, songOut, pan, lp, sfx, duck, sched, menace = 0, heart = 0, nextBeat = 0;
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

  // ---------- the sung ones ----------
  const songs = {}; let song = 'all', live = [], slotOn = null, second = null, sample = null;
  const load = (k) => {
    if (!ac) return Promise.resolve(null);
    return songs[k] || (songs[k] = fetch(`sounds/ly-song-${k}-1.mp3`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).then((b) => {
      // where the singing starts and stops, and how loud it is, so they all match
      const d = b.getChannelData(0), W = Math.floor(b.sampleRate * 0.05), lv = []; for (let i = 0; i + W < d.length; i += W) { let e = 0; for (let j = i; j < i + W; j += 4) e += d[j] * d[j]; lv.push(Math.sqrt(e / (W / 4))); }
      const on = lv.map((v, i) => (v > 0.008 ? i : -1)).filter((i) => i >= 0), rms = Math.sqrt(on.reduce((a, i) => a + lv[i] * lv[i], 0) / on.length);
      return (songs[k].ready = { b, from: Math.max(0, on[0] * 0.05 - 0.05), to: Math.min(b.duration, on[on.length - 1] * 0.05 + 0.1), gain: 0.09 / rms });
    }).catch(() => { delete songs[k]; return null; }));
  };
  A.clock = () => Date.now() / 1000;                     // (the game puts the town's clock here)
  const now4 = () => (song === 'all' ? songAt(Math.floor(A.clock() / SLOT)) : song);
  const ready = (k = now4()) => (songs[k] && songs[k].ready) || null;
  const JOIN = 1.2;                                      // seconds the end of one time through runs under the start of the next
  // one time through: her own voice, and under it the second, out of tune, silent until she's after someone
  // (into: seconds since this slot began; she's picked up part way through if you've only just arrived)
  const sing = (S, t, into) => {
    const from = S.from + into, len = Math.max(0.5, Math.min(S.to - from, SLOT + JOIN - into)), g = ac.createGain(), out2 = Math.min(JOIN, len / 3); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(S.gain, t + Math.min(0.8, len / 3)); g.gain.setValueAtTime(S.gain, t + len - out2); g.gain.linearRampToValueAtTime(0, t + len); g.connect(songIn);
    const a = ac.createBufferSource(); a.buffer = S.b; a.connect(g); a.start(t, from, len);
    const b = ac.createBufferSource(), g2 = ac.createGain(); g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(1, t + Math.min(0.8, len / 3)); g2.gain.setValueAtTime(1, t + len - out2); g2.gain.linearRampToValueAtTime(0, t + len); b.buffer = S.b; b.connect(g2); g2.connect(second); second.connect(songIn); b.start(t + 0.09, from, len);
    live.push({ a, b, g, end: t + len });
  };
  const hush = () => { for (const l of live) { l.g.gain.cancelScheduledValues(ac.currentTime); l.g.gain.setTargetAtTime(0, ac.currentTime, 0.1); l.a.stop(ac.currentTime + 0.6); l.b.stop(ac.currentTime + 0.05); } live = []; slotOn = null; };
  A.song = (k) => { if (k !== 'all' && !SONGS[k] || k === song) return; if (ac) hush(); song = k;  };
  A.sample = (k) => {
    if (!ac) return; if (sample) { sample.stop(); sample = null; }
    const play = (S) => { if (!S) return; const s2 = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime + 0.05; s2.buffer = S.b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(S.gain * 1.6, t + 0.3); g.gain.setValueAtTime(S.gain * 1.6, t + 10); g.gain.linearRampToValueAtTime(0, t + 12); s2.connect(g); g.connect(out); s2.start(t, S.from, 12.1); sample = s2; };
    load(k).then(play);
  };
  A.singing = () => ({ song, now: now4(), into: +(A.clock() % SLOT).toFixed(1), sung: !!ready(), live: live.length, second: second ? second.gain.value : 0 });

  A.start = () => {
    if (ac) { ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = vol; master.connect(ac.destination);
    // a ceiling over the lot: straight through up to 0.6, then bending over, so nothing ever goes past 0.92
    top = ac.createWaveShaper(); { const n = 4097, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 4, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.32 * Math.tanh((a - 0.6) / 0.32)); } top.curve = c; }
    const into = ac.createGain(); into.gain.value = 0.25; into.connect(top); top.connect(master); top = into;                 // (the curve covers four times full scale)
    out = ac.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = 20000; out.Q.value = 0.3; out.connect(top);   // your ears: everything you hear goes through them
    songIn = ac.createGain(); lp = ac.createBiquadFilter(); songOut = ac.createGain();
    const dl = ac.createDelay(), fb = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 1400; dl.delayTime.value = 0.37; fb.gain.value = 0.4; songOut.gain.value = 0;
    songIn.connect(lp); lp.connect(songOut); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(songOut);
    pan = ac.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0;
    const cap = ac.createDynamicsCompressor(); cap.threshold.value = -9; cap.ratio.value = 10;     // close to, loud, but never torn
    songOut.connect(cap); cap.connect(pan); pan.connect(out);
    second = ac.createGain(); second.gain.value = 0; for (const k in SONGS) load(k);
    sfx = ac.createDynamicsCompressor(); sfx.threshold.value = -12; sfx.ratio.value = 12;
    duck = ac.createGain(); sfx.connect(duck); duck.connect(out);   // everything but the song: pushed down when she's close
    sched = setInterval(() => {
      const S = ready();
      if (S) {
        live = live.filter((l) => l.end > ac.currentTime); const c = A.clock(), slot = Math.floor(c / SLOT);
        if (slotOn !== slot) { slotOn = slot; sing(S, ac.currentTime + 0.05, c - slot * SLOT); }
        second.gain.setTargetAtTime(menace > 0.05 ? S.gain * (0.25 + menace * 0.6) : 0, ac.currentTime, 0.6);
        for (const l of live) { l.b.detune.setTargetAtTime(-menace * 130, ac.currentTime, 0.8); l.a.detune.setTargetAtTime(-menace * 25, ac.currentTime, 1.2); }     // sagging out of tune as she closes in
      }
    }, 120);
    const names = ['ly-scream', 'ly-scream-f', 'ly-wail', 'ly-bite', 'ly-chew', 'ly-tear', 'ly-swallow', 'sh-moan', 'sh-alert', 'sh-groan', 'sh-die', 'sh-attack',
      'hit-pipe', 'hit-heavy', 'swing', 'claw-hit', 'block-hit', 'step-dirt', 'rummage', 'gate-winch', 'gate-slam', 'alarm-bell', 'trapdoor', 'gate-break', 'hum-m', 'hum-f', 'wood-creak', 'wood-step', 'wood-take'];
    for (const full of names) for (let k = 1; k <= 4; k++) {
      const n = full.startsWith('ly-') ? full.slice(3) : full;
      fetch(`sounds/${full}-${k}.mp3`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b))
        .then((a) => (buf[n] = buf[n] || []).push(a)).catch(() => {});
    }
    A.on = true;
  };

  A.update = (L, M) => {
    if (!ac) return;
    const now = ac.currentTime, dist = Math.hypot(M.x - L.x, M.z - L.z);
    menace = Math.max(M.menace, Math.max(0, (12 - dist) / 12) * 0.6);     // close is wrong, whatever it's doing
    const listening = M.mode === 'listen' || M.mode === 'wail';                                 // the sudden quiet
    // it swells steeply in the last 15 m, and pushes everything else down, so it cuts through a fight
    const near = Math.max(0, (15 - dist) / 15);
    const vol = listening ? 0.02 : Math.max(0, Math.min(0.9, (40 - dist) / 40)) * (0.35 + menace * 0.65) * (1 + 2.2 * near * near);
    duck.gain.setTargetAtTime(listening ? 1 : 1 - 0.55 * near, now, 0.25);
    // your heartbeat (insanity): lub-dub, faster as it climbs
    if (heart > 0.01 && now >= nextBeat) {
      const gap = 1.1 - 0.6 * heart;
      for (const [off, f, g] of [[0, 58, 0.55], [0.16, 50, 0.4]]) {
        const o = ac.createOscillator(), gn = ac.createGain(), t = now + off;
        o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.15);
        gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g * (0.3 + 0.7 * heart), t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(gn); gn.connect(out); o.start(t); o.stop(t + 0.25);
      }
      nextBeat = now + gap;
    }
    songOut.gain.setTargetAtTime(vol, now, listening ? 0.08 : 0.4);
    lp.frequency.setTargetAtTime(700 + (1 - Math.min(1, dist / 40)) * 5500, now, 0.3);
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
  // g: 1 for the victim, less for someone watching from further off
  A.eaten = (g = 1, voice = 'm') => {          // voice: 'm' | 'f', whose scream it is
    if (!ac) return;
    const t = ac.currentTime;
    clip(voice === 'f' && buf['scream-f'] ? 'scream-f' : 'scream', t + 0.05, 0.55 * g, 0.62); clip('bite', t + 0.66, 1.3 * g); clip('tear', t + 0.95, 1.6 * g);
    clip('chew', t + 1.15, 1.3 * g, 1.2); clip('bite', t + 1.7, 0.9 * g); clip('swallow', t + 2.1, 1.4 * g);
  };
  // the shriek as the maw opens: a falling band of noise and a dissonant swell of the song's voice
  A.screech = (g = 1) => {
    if (!ac) return;
    const len = 1.1, b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) { const f = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - f, 1.5); }
    const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain(), t0 = ac.currentTime;
    src.buffer = b; bp.type = 'bandpass'; bp.Q.value = 6; bp.frequency.setValueAtTime(2400, t0); bp.frequency.exponentialRampToValueAtTime(500, t0 + len);
    gn.gain.value = 0.9 * g; src.connect(bp); bp.connect(gn); gn.connect(sfx); src.start();
    for (const m of [61, 62, 66]) voice(m, t0, 1.6, (Math.random() - 0.5) * 60, 0.12 * g);
  };

  // the wail: as loud as anything gets close to (but held under a ceiling), carrying a long way; it leaves your ears
  // ringing and the world muffled for a few seconds if you were near
  A.wail = (x, z, dist) => {
    if (!ac) return;
    const takes = buf.wail, t = ac.currentTime, near = Math.max(0, 1 - dist / 28);
    const g = ac.createGain(), lim = ac.createDynamicsCompressor(), p = ac.createPanner(), f = ac.createBiquadFilter(); lim.threshold.value = -14; lim.ratio.value = 20; lim.attack.value = 0.002;
    g.gain.value = Math.max(0.05, 1.3 * Math.pow(Math.max(0, 1 - dist / 95), 1.6)); f.type = 'lowpass'; f.frequency.value = 1200 + 12000 * Math.max(0, 1 - dist / 60);
    p.panningModel = 'HRTF'; p.rolloffFactor = 0; if (p.positionX) { p.positionX.value = x; p.positionY.value = 2.4; p.positionZ.value = z; } else p.setPosition(x, 2.4, z);
    g.connect(f); f.connect(lim); lim.connect(p); p.connect(top);
    if (takes && takes.length) {
      const s = ac.createBufferSource(), b = takes[Math.floor(Math.random() * takes.length)], lvl = ac.createGain(); s.buffer = b;
      if (!b.hit) {                                       // straight in at full voice, and every take as loud as the next
        const d = b.getChannelData(0), W = Math.floor(b.sampleRate * 0.05), v = []; for (let i = 0; i + W < d.length; i += W) { let e = 0; for (let j = i; j < i + W; j++) e += d[j] * d[j]; v.push(Math.sqrt(e / W)); }
        const m = Math.max(...v); b.hit = { from: Math.max(0, v.findIndex((q) => q > m * 0.5) - 1) * 0.05, gain: 0.3 / m };
      }
      lvl.gain.value = b.hit.gain; s.connect(lvl); lvl.connect(g); s.start(t, b.hit.from);
    } else A.screech(near);
    if (near > 0.05) {
      out.frequency.cancelScheduledValues(t); out.frequency.setValueAtTime(20000, t); out.frequency.exponentialRampToValueAtTime(Math.max(420, 3000 - 2600 * near), t + 0.25); out.frequency.setValueAtTime(Math.max(420, 3000 - 2600 * near), t + 2.6); out.frequency.exponentialRampToValueAtTime(20000, t + 6.5);
      const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = 5200; og.gain.setValueAtTime(0.0001, t + 1.4); og.gain.exponentialRampToValueAtTime(0.03 * near, t + 2.6); og.gain.exponentialRampToValueAtTime(0.0001, t + 7); o.connect(og); og.connect(top); o.start(t); o.stop(t + 7.1);
    }
  };

  // an alarm clock: a dry tick, then a small hard bell hammered for most of a second
  const spot = (x, z, g) => { const p = ac.createPanner(), q = ac.createGain(); p.panningModel = 'HRTF'; p.rolloffFactor = 0; if (p.positionX) { p.positionX.value = x; p.positionY.value = 0.3; p.positionZ.value = z; } else p.setPosition(x, 0.3, z); q.gain.value = g; q.connect(p); p.connect(out); return q; };
  // in a hush, everything goes: k 0 (normal) .. 1 (nothing at all)
  let hushed = 0; A.hush = (k) => { if (!master || Math.abs(k - hushed) < 0.004 && !(k < 0.004 && hushed)) return; hushed = k < 0.004 ? 0 : k; master.gain.setTargetAtTime(vol * Math.pow(1 - Math.min(1, hushed), 1.6), ac.currentTime, 0.05); };
  // frost running out from where a stone fell: a handful of tiny cracks
  A.crackle = (x, z, at) => { if (!ac) return; const d = Math.hypot(at.x - x, at.z - z); if (d > 26) return; const into = spot(x, z, 0.5 * (1 - d / 26)); for (let i = 0; i < 14; i++) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + Math.random() * Math.random() * 0.9; o.type = 'triangle'; o.frequency.setValueAtTime(2400 + Math.random() * 3800, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.03); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05); o.connect(g); g.connect(into); o.start(t); o.stop(t + 0.06); } };
  // wading: a slosh of filtered noise, no two the same
  A.splash = (v) => { if (!ac) return; const n = ac.sampleRate * 0.5 | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2) * Math.min(1, i / 900); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = b; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(700 + Math.random() * 500, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.4); g.gain.value = 0.3 * v; s.connect(f); f.connect(g); g.connect(out); s.start(t); };
  A.tick = (x, z, at) => { if (!ac) return; const d = Math.hypot(at.x - x, at.z - z); if (d > 12) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'square'; o.frequency.value = 2600; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.02); o.connect(g); g.connect(spot(x, z, 1 - d / 12)); o.start(t); o.stop(t + 0.03); };
  A.ring = (x, z, d) => { if (!ac || d > 60) return; const to = spot(x, z, 0.5 * Math.pow(1 - d / 60, 1.5)), t = ac.currentTime; for (const f of [2093, 2637, 5274]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); for (let k = 0; k < 22; k++) { g.gain.setValueAtTime(f > 5000 ? 0.12 : 0.3, t + k * 0.042); g.gain.exponentialRampToValueAtTime(0.03, t + k * 0.042 + 0.038); } g.gain.linearRampToValueAtTime(0, t + 1.0); o.connect(g); g.connect(to); o.start(t); o.stop(t + 1.05); } };

  // a footstep: a short filtered tap, louder when sprinting
  A.step = (loud) => {
    if (!ac) return;
    if (A.play('step-dirt', 0.12 + loud * 0.5, null, 0.9 + loud * 0.2)) return;
    const t = ac.currentTime, n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * 0.08, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    n.buffer = b;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + loud * 900;
    const g = ac.createGain(); g.gain.value = 0.05 + loud * 0.2;
    n.connect(f); f.connect(g); g.connect(sfx); n.start(t);
  };
  // fight sounds, made on the spot: g is loudness (0..1, less from further off)
  const noiseBuf = (len) => { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  A.fx = (kind, g = 1) => {
    if (!ac || g <= 0.01) return;
    const t = ac.currentTime, out = ac.createGain(); out.connect(sfx);
    if (kind === 'swing' || kind === 'heavy') {          // a whoosh: band of noise sweeping down
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = noiseBuf(0.3);
      f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(kind === 'heavy' ? 900 : 1500, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.25);
      out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.35 * g, t + 0.06); out.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      n.connect(f); f.connect(out); n.start(t);
    } else if (kind === 'hit' || kind === 'slam') {      // a body blow: a low thump and a short crack
      const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(kind === 'slam' ? 90 : 140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
      og.gain.setValueAtTime((kind === 'slam' ? 1.2 : 0.8) * g, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.35);
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = noiseBuf(0.08); f.type = 'lowpass'; f.frequency.value = kind === 'slam' ? 700 : 1800;
      const ng = ac.createGain(); ng.gain.setValueAtTime(0.5 * g, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      n.connect(f); f.connect(ng); ng.connect(out); n.start(t);
      out.gain.value = 1;
    } else if (kind === 'block') {                       // wood and metal taking it
      const o = ac.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.12);
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
      out.gain.setValueAtTime(0.3 * g, t); out.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(f); f.connect(out); o.start(t); o.stop(t + 0.2);
    } else if (kind === 'groan' || kind === 'die') {     // a deep, wet groan, pitch sagging
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), len = kind === 'die' ? 1.6 : 0.7;
      o.type = 'sawtooth'; o2.type = 'sawtooth';
      o.frequency.setValueAtTime(95 + Math.random() * 20, t); o.frequency.exponentialRampToValueAtTime(55, t + len);
      o2.frequency.setValueAtTime(101 + Math.random() * 20, t); o2.frequency.exponentialRampToValueAtTime(52, t + len);
      f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(280, t + len);
      out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.45 * g, t + 0.08); out.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(f); o2.connect(f); f.connect(out); o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05);
    } else if (kind === 'roar') {                        // the wind-up: a rising, throaty bellow (the tell, by ear)
      const o = ac.createOscillator(), f = ac.createBiquadFilter(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(130, t + 0.8);
      f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(900, t + 0.8);
      out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.4 * g, t + 0.3); out.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(f); f.connect(out); o.start(t); o.stop(t + 0.95);
    }
  };
  // a recorded clip (ElevenLabs), from a place in the world if pos is given, else in your head.
  // Returns false if the clip isn't there (yet), so the caller can fall back to A.fx.
  A.play = (name, g = 1, pos = null, rate = 1) => {
    if (!ac || g <= 0.01) return !!ac;
    const takes = buf[name]; if (!takes || !takes.length) return false;
    const s = ac.createBufferSource(), gn = ac.createGain();
    // a random take, but never the same one twice in a row
    let k = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && k === lastTake[name]) k = (k + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length;
    lastTake[name] = k;
    s.buffer = takes[k]; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    gn.gain.value = g; s.connect(gn);
    if (pos) {
      const p = ac.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2; p.rolloffFactor = 1.2; p.maxDistance = 60;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y ?? 1.5; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y ?? 1.5, pos.z);
      gn.connect(p); p.connect(sfx);
    } else gn.connect(sfx);
    s.start();
    return true;
  };
  A.volume = (v) => { vol = v; if (master) master.gain.setTargetAtTime(v * Math.pow(1 - hushed, 1.6), ac.currentTime, 0.02); };
  A.setHeart = (h) => { heart = Math.max(0, Math.min(1, h)); };
  // a snatch of her song from somewhere she isn't (insanity): a few notes, from (x, z)
  A.phantom = (x, z, g = 0.5) => {
    if (!ac) return;
    const pn = ac.createPanner(); pn.panningModel = 'HRTF'; pn.distanceModel = 'linear'; pn.rolloffFactor = 0;
    if (pn.positionX) { pn.positionX.value = x; pn.positionY.value = 2.2; pn.positionZ.value = z; } else pn.setPosition(x, 2.2, z);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1300; const gn = ac.createGain(); gn.gain.value = g;
    f.connect(gn); gn.connect(pn); pn.connect(out);
    const S = ['ooh', 'broken', 'hum'].map((k) => (k === now4() ? null : ready(k))).filter(Boolean)[Math.random() * 2 | 0] || (now4() === 'box' ? null : ready());      // (never the music box: that's only ever her)
    if (S) { const s2 = ac.createBufferSource(), g2 = ac.createGain(), t = ac.currentTime + 0.05, L = 4.5; s2.buffer = S.b; s2.detune.value = (Math.random() - 0.5) * 80; g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(S.gain * 1.2, t + 0.7); g2.gain.setValueAtTime(S.gain * 1.2, t + L - 1.4); g2.gain.linearRampToValueAtTime(0, t + L); s2.connect(g2); g2.connect(f); s2.start(t, S.from + Math.random() * (S.to - S.from - L), L + 0.1); return; }
  };
  A.stop = () => clearInterval(sched);
  return A;
}
