// The Lullaby's body and animation, moved over from the demo (lullabye-demo): the black shroud
// with its ragged hem, the long tilted head, eyes that wake up close, the maw of teeth, the arm rig
// that swings round to grab you even from behind, the tendrils and the smoke.
//
//   const M = createLullabyModel(scene);
//   M.update(dt, t, {
//     x, z, face, speed, mode,       // from the AI (js/lullaby.js), as everyone sees it
//     look: {x, z},                  // who it is turned towards: its victim, or the nearest player
//     dist,                          // from my camera, for the eyes
//   });
//   M.grab(id) / M.drop() / M.eat()  // the attack: lunge, lift, the maw, the bite
//   M.attack                         // { t, lift, bite, lunge, victim } or null
//   M.faceWorld(v)                   // where its face is, for the victim's camera
import * as T from 'three';

export function createLullabyModel(scene) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lam = (o) => new T.MeshLambertMaterial(Object.assign({ flatShading: true }, o));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
  const L = (a, b, f) => a + (b - a) * f;

  const monster = new T.Group(); scene.add(monster);
  const body = new T.Group(); monster.add(body);
  const pale = lam({ color: 0x0f0f0f, emissive: 0x040404 });

  // shroud: one continuous shape fading down into ragged shadow
  let shroudGeo, shroudBase;
  {
    const prof = [[0.09, 2.38], [0.2, 2.27], [0.33, 2.14], [0.31, 1.9], [0.27, 1.62], [0.25, 1.38], [0.3, 1.15], [0.36, 0.92], [0.42, 0.7], [0.48, 0.46], [0.55, 0.22], [0.6, 0.02]]
      .map(([r, y]) => new T.Vector2(r, y));
    const g = new T.LatheGeometry(prof, 12);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    const top = new T.Color(0x161616), low = new T.Color(0x0b0b0b), c = new T.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < 1.2) {
        const ang = Math.atan2(p.getZ(i), p.getX(i)), n = Math.sin(ang * 7.3 + y * 13) * Math.cos(ang * 3.1 - y * 7);
        const k = 1 + n * 0.3 * (1.2 - y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setY(i, y + n * 0.04);
      }
      const f = Math.min(1, Math.max(0, (y - 0.55) / 0.85));
      c.copy(low).lerp(top, f * f); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.computeVertexNormals();
    shroudGeo = g; shroudBase = Float32Array.from(p.array);
    body.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x030303, flatShading: true })));
  }

  // head, and the rig the arms hang from
  const neck = new T.Group(); neck.position.y = 2.36; neck.rotation.order = 'YXZ'; body.add(neck);
  const armRig = new T.Group(); body.add(armRig);
  {
    const hg = new T.SphereGeometry(0.19, 8, 6); hg.scale(0.85, 1.3, 0.92);
    const head = new T.Mesh(hg, lam({ color: 0x121212, emissive: 0x050505 })); head.position.y = 0.2; neck.add(head);
    const hood = new T.Mesh(new T.SphereGeometry(0.23, 7, 5, Math.PI * 0.5, Math.PI, 0, Math.PI * 0.62), pale);
    hood.scale.set(1, 1.35, 1); hood.position.set(0, 0.18, -0.02); neck.add(hood);
  }

  // face: eyes and the maw
  const face = new T.Group(); face.position.set(0, 0.2, 0); neck.add(face);
  const eyes = [];
  {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,230,220,1)'); gr.addColorStop(0.25, 'rgba(255,40,30,.95)'); gr.addColorStop(1, 'rgba(255,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32); const eyeTex = new T.CanvasTexture(c); eyeTex.magFilter = T.NearestFilter;
    for (const [x, y, s] of [[-0.065, 0.06, 0.16], [0.065, 0.06, 0.16], [-0.04, 0.14, 0.08], [0.045, 0.15, 0.07], [0, 0.19, 0.06]]) {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: eyeTex, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
      sp.position.set(x, y, 0.2); sp.scale.set(s, s, 1); sp.userData.s = s; face.add(sp); eyes.push(sp);
    }
  }
  const maw = new T.Group(); maw.position.set(0, -0.08, 0.17); maw.scale.setScalar(0.001); face.add(maw);
  const jawTop = new T.Group(), jawLow = new T.Group(); maw.add(jawTop, jawLow);
  {
    const inner = new T.Mesh(new T.CircleGeometry(0.2, 8), new T.MeshBasicMaterial({ color: 0x2a0303 }));
    inner.position.z = -0.03; maw.add(inner);
    const toothMat = lam({ color: 0xd8d2c0, emissive: 0x2a2822 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.4, r = 0.2, len = 0.11 + Math.cos(a) * 0.07;
      const top = new T.Mesh(new T.ConeGeometry(0.03, len, 4), toothMat);
      top.position.set(Math.sin(a) * r, 0.02 + Math.cos(a) * 0.03, Math.cos(a) * 0.04); top.rotation.x = Math.PI; top.position.y -= len / 2 - 0.04; jawTop.add(top);
      const low = new T.Mesh(new T.ConeGeometry(0.027, len * 0.85, 4), toothMat);
      low.position.set(Math.sin(a) * r * 0.95, -0.02 - Math.cos(a) * 0.03 + len * 0.4, Math.cos(a) * 0.04); jawLow.add(low);
    }
  }

  // arms: shoulder > elbow > wrist
  const limb = (len, r) => { const g = new T.CylinderGeometry(r * 0.8, r, len, 5); g.translate(0, -len / 2, 0); return new T.Mesh(g, pale); };
  const hand = () => {
    const h = new T.Group();
    const palm = new T.Mesh(new T.BoxGeometry(0.07, 0.11, 0.025), pale); palm.position.y = -0.055; h.add(palm);
    for (let i = 0; i < 4; i++) { const f = limb(0.13 + (i == 1 || i == 2 ? 0.02 : 0), 0.009); f.position.set(-0.026 + i * 0.017, -0.11, 0); f.rotation.x = 0.15 + i * 0.05; h.add(f); }
    const th = limb(0.08, 0.01); th.position.set(0.04, -0.03, 0); th.rotation.z = 0.6; h.add(th);
    return h;
  };
  const arm = (side, upRot, foreRot, handRot) => {
    const sh = new T.Group(); sh.position.set(side * 0.3, 2.13, 0); armRig.add(sh);
    sh.add(limb(0.6, 0.04)); sh.rotation.set(upRot[0], 0, upRot[1]);
    const el = new T.Group(); el.position.y = -0.6; sh.add(el);
    el.add(limb(0.55, 0.033)); el.rotation.set(foreRot[0], 0, foreRot[1]);
    const wr = new T.Group(); wr.position.y = -0.55; el.add(wr);
    wr.add(hand()); wr.rotation.set(handRot[0], 0, handRot[1]);
    return { sh, el, wr };
  };
  const raised = arm(-1, [-0.35, -0.55], [-0.2, -1.85], [-1.1, 0.2]);   // rocking a cradle
  const hanging = arm(1, [0.05, 0.14], [0.08, 0.06], [0.1, 0]);

  // tendrils: tapered tubes, one mesh
  const TN = 10, TR = 4, TCOUNT = 30, tendrils = [], tGeo = new T.BufferGeometry();
  {
    for (let k = 0; k < TCOUNT; k++) {
      const a = rnd() * Math.PI * 2, r0 = 0.3 + rnd() * 0.2, h0 = 0.1 + rnd() * 0.95, reach = 0.5 + rnd() * 1.4, base = [];
      for (let s = 0; s <= TN; s++) { const u = s / TN; base.push([Math.cos(a) * (r0 + u * reach), h0 * (1 - u) * (1 - u * 0.3) + 0.03, Math.sin(a) * (r0 + u * reach)]); }
      tendrils.push({ base, a, ph: rnd() * 6, w: 0.045 + rnd() * 0.05 });
    }
    const idx = [];
    for (let k = 0; k < TCOUNT; k++) for (let s = 0; s < TN; s++) for (let r = 0; r < TR; r++) {
      const o = k * (TN + 1) * TR, a = o + s * TR + r, b = o + s * TR + (r + 1) % TR, c2 = a + TR, d = b + TR;
      idx.push(a, c2, b, b, c2, d);
    }
    tGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(TCOUNT * (TN + 1) * TR * 3), 3));
    tGeo.setIndex(idx);
    const tm = new T.Mesh(tGeo, new T.MeshLambertMaterial({ color: 0x0d0d0d, flatShading: true, side: T.DoubleSide }));
    tm.frustumCulled = false; monster.add(tm);
  }
  const _p = [], _t = new T.Vector3(), _n1 = new T.Vector3(), _n2 = new T.Vector3(), _up = new T.Vector3(0, 1, 0);
  for (let s = 0; s <= TN; s++) _p.push(new T.Vector3());
  const updateTendrils = (t, trail, crawl) => {
    const pos = tGeo.attributes.position; let v = 0;
    for (const td of tendrils) {
      for (let s = 0; s <= TN; s++) {
        const u = s / TN, b = td.base[s], sp = 1 + crawl * 2.5;
        const w = Math.sin(t * 0.9 * sp + td.ph + u * 4.5) * 0.18 * u, h = Math.sin(t * 1.3 * sp + td.ph + u * 3) * 0.06 * u;
        const pull = Math.sin(t * 3.2 + td.ph) * 0.22 * u * crawl;
        _p[s].set(b[0] - Math.sin(td.a) * w, b[1] + h + trail * u * 0.25, b[2] + Math.cos(td.a) * w - trail * u * u * 1.1 + pull);
      }
      for (let s = 0; s <= TN; s++) {
        _t.subVectors(_p[Math.min(TN, s + 1)], _p[Math.max(0, s - 1)]).normalize();
        _n1.crossVectors(_t, _up); if (_n1.lengthSq() < 1e-4) _n1.set(1, 0, 0); _n1.normalize();
        _n2.crossVectors(_t, _n1);
        const rad = td.w * Math.pow(1 - s / TN, 1.3) + 0.004;
        for (let r = 0; r < TR; r++) {
          const th = r / TR * Math.PI * 2, cx = Math.cos(th) * rad, sy = Math.sin(th) * rad;
          pos.setXYZ(v++, _p[s].x + _n1.x * cx + _n2.x * sy, _p[s].y + _n1.y * cx + _n2.y * sy, _p[s].z + _n1.z * cx + _n2.z * sy);
        }
      }
    }
    pos.needsUpdate = true; tGeo.computeVertexNormals();
  };

  // smoke specks
  const SMOKE = 160, smokeGeo = new T.BufferGeometry(), smokePos = new Float32Array(SMOKE * 3), smokeVel = [];
  const resetSpeck = (i) => {
    const a = rnd() * Math.PI * 2, r = 0.2 + rnd() * 0.3;
    smokePos[i * 3] = Math.cos(a) * r; smokePos[i * 3 + 1] = 0.1 + rnd() * 1.1; smokePos[i * 3 + 2] = Math.sin(a) * r;
    return [Math.cos(a) * 0.12 * (0.5 + rnd()), -0.05 - rnd() * 0.08, Math.sin(a) * 0.12 * (0.5 + rnd()), rnd() * 3];
  };
  for (let i = 0; i < SMOKE; i++) smokeVel.push(resetSpeck(i));
  smokeGeo.setAttribute('position', new T.BufferAttribute(smokePos, 3));
  monster.add(new T.Points(smokeGeo, new T.PointsMaterial({ color: 0x141414, size: 0.07, transparent: true, opacity: 0.7 })));

  // cold glow behind the head keeps the black silhouette readable in fog
  {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.4, 'rgba(230,238,232,.35)'); gr.addColorStop(1, 'rgba(230,238,232,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const glow = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), color: 0xe2ebe4, transparent: true, opacity: 0.4, depthWrite: false }));
    glow.position.set(0, 2.6, -0.25); glow.scale.set(3, 3, 1); monster.add(glow);
    const pl = new T.PointLight(0xdde6e0, 0.35, 4); pl.position.set(0, 2.2, 0.6); monster.add(pl);
  }

  // ---------- animation state ----------
  // The attack runs on the demo's clock: lunge 0.7-1.4, lift from 1.2, the maw opens at 2.3,
  // the bite 2.4-3.0. The game's grab lasts RULES.grabTime (2.2 s), so that is stretched to
  // reach 2.5 (the eat) right when the game says eat, and runs on in real time after it.
  const M = { group: monster, attack: null };
  let facing = 0, hunt = 0, open = 0, lunge = 0, lift = 0, bite = 0, headYaw = 0, armYaw = 0, speedNow = 0;
  const STRETCH = (2.5 - 0.7) / 2.2;
  M.grab = (victim) => { M.attack = { t: 0.7, victim, ate: false, screeched: false }; };
  M.drop = () => { M.attack = null; };
  M.eat = () => { if (M.attack) { M.attack.ate = true; M.attack.t = Math.max(M.attack.t, 2.5); } };
  M.faceWorld = (v) => face.getWorldPosition(v);

  M.update = (dt, t, s) => {
    const A = M.attack;
    if (A) { A.t += dt * (A.ate ? 1 : STRETCH); if (!A.ate) A.t = Math.min(A.t, 2.49); if (A.ate && A.t > 3.6) M.attack = null; }
    const at = A ? A.t : 0;

    monster.position.set(s.x, 0, s.z);
    speedNow += ((A ? 0 : s.speed || 0) - speedNow) * Math.min(1, dt * 4);
    if (!A) { let d = (s.face || 0) - facing; d = Math.atan2(Math.sin(d), Math.cos(d)); facing += d * Math.min(1, dt * (s.mode === 'lock' ? 4 : 1.5)); }
    monster.rotation.y = facing;

    const hunting = A || s.mode === 'hunt' || s.mode === 'lock' || s.mode === 'grab';
    hunt += ((hunting ? 1 : 0) - hunt) * Math.min(1, dt * 2.5);
    const wantOpen = A ? (at < 2.3 ? 0.2 : Math.min(1, (at - 2.3) / 0.35)) : 0;
    open += (wantOpen - open) * Math.min(1, dt * 6);
    lunge += ((A && at > 0.7 && at < 1.4 ? 1 : 0) - lunge) * Math.min(1, dt * 8);
    lift = A ? ease((at - 1.2) / 1.0) : Math.max(0, lift - dt * 2);
    bite = A ? ease((at - 2.4) / 0.6) : 0;
    if (A) Object.assign(A, { lift, bite, lunge, open });

    const mov = clamp(speedNow / 1.5, 0, 1), walkMov = A ? 0 : mov, calm = 1 - hunt;
    body.position.y = 0.06 + Math.sin(t * 0.6) * 0.06 + walkMov * Math.abs(Math.sin(t * 3.2)) * 0.12;
    body.rotation.x = A ? (lunge * 0.12 + bite * 0.06) * Math.cos(armYaw) : walkMov * 0.22 + hunt * 0.1;
    body.rotation.z = Math.sin(t * 0.35) * 0.035 * (A ? 0 : 1) + walkMov * Math.sin(t * 3.2) * 0.07;
    body.rotation.y = Math.sin(t * 0.2) * 0.12 * calm;
    // a listening tilt when it stops to listen, twitching when it hunts
    const listen = s.mode === 'listen' ? 1 : 0;
    neck.rotation.z = (0.38 + Math.sin(t * 0.45) * 0.09) * calm + listen * 0.25 + hunt * Math.sin(t * 7) * Math.sin(t * 2.3) * 0.3;
    neck.rotation.x = L(0.08 + Math.sin(t * 0.3 + 1) * 0.05 - open * 0.3, -0.06, lift);
    const reach = hunt + lunge * 0.3, jit = Math.sin(t * 6) * 0.05 * hunt;
    raised.sh.rotation.set(L(L(-0.35, -1.45, reach) + jit, -1.5, lift), 0, L(L(-0.55, -0.22, reach), -0.5, lift));
    raised.el.rotation.z = L(L(-1.85 + Math.sin(t * 1.1) * 0.13, -0.15, reach), 0.65, lift);
    raised.wr.rotation.set(L(-1.1, 0.3, reach), 0, L(0.2 + Math.sin(t * 1.1 + 0.6) * 0.18, 0, reach));
    hanging.sh.rotation.set(L(L(0.05, -1.4, reach) - jit, -1.5, lift), 0, L(L(0.14 + Math.sin(t * 0.5) * 0.03, 0.25, reach), 0.5, lift));
    hanging.el.rotation.x = L(L(0.08, -0.15, reach), -0.1, lift);
    hanging.el.rotation.z = -lift * 0.65;
    maw.scale.setScalar(0.001 + open * 1.6);
    jawTop.position.y = open * 0.07; jawLow.position.y = -open * 0.1;
    jawTop.rotation.x = -open * 0.25; jawLow.rotation.x = open * 0.3;
    const glowAmt = A ? 1 : clamp((7 - s.dist) / 4.5, 0, 1);
    eyes.forEach((e, i) => { e.material.opacity = glowAmt * (0.75 + 0.25 * Math.sin(t * 13 + i * 2)); const k = e.userData.s * (1 + open * 0.4); e.scale.set(k, k, 1); });

    // the head flicks round to whoever it is after, and in a grab the arms swing round too
    let rel = 0;
    if (s.look) { rel = Math.atan2(s.look.x - s.x, s.look.z - s.z) - facing - body.rotation.y; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); }
    if (A) { if (at > 0.75) headYaw += (rel - headYaw) * Math.min(1, dt * 16); }
    else headYaw += ((hunting && s.look ? clamp(rel, -1.3, 1.3) : 0) - headYaw) * Math.min(1, dt * 3);
    neck.rotation.y = headYaw;
    const grab = A ? 1 : 0;
    armYaw += (rel * grab - armYaw) * Math.min(1, dt * (grab ? 10 : 3));
    armRig.rotation.y = armYaw;

    updateTendrils(t, A ? 0 : speedNow * 0.6, mov);
    {
      const p = shroudGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const by = shroudBase[i * 3 + 1]; if (by > 1.2) continue;
        const k = 1.2 - by, bx = shroudBase[i * 3], bz = shroudBase[i * 3 + 2], ph = Math.atan2(bz, bx) * 3 + by * 6;
        const sc = 1 + Math.sin(t * 1.4 + ph) * 0.06 * k;
        p.setXYZ(i, bx * sc, by + Math.sin(t * 1.1 + ph) * 0.02 * k, bz * sc - (A ? 0 : speedNow * 0.6) * k * k * 0.35);
      }
      p.needsUpdate = true;
    }
    for (let i = 0; i < SMOKE; i++) {
      const v = smokeVel[i]; v[3] -= dt;
      smokePos[i * 3] += v[0] * dt; smokePos[i * 3 + 1] += v[1] * dt; smokePos[i * 3 + 2] += v[2] * dt;
      if (v[3] < 0 || smokePos[i * 3 + 1] < 0) smokeVel[i] = resetSpeck(i);
    }
    smokeGeo.attributes.position.needsUpdate = true;
  };
  return M;
}
