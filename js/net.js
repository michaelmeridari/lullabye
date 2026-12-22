// Multiplayer, client side (as ORCA's js/net.js, much smaller): talks to the town's room
// (worker/index.js) by WebSocket.
//
//   const net = createNet({ town, name, on });   on(kind, ...args) gets everything below
//   net.connect()         (set net.name first: it is sent on joining)
//   net.online            true while connected
//   net.id, net.hostId    my id; the host's (the host runs the monsters). net.isHost()
//   net.sendState(d)      my state; call every frame, it paces itself to 15 a second
//   net.sendMonsters(d)   (the host) the monsters' state, paced the same
//   net.event(k, d)       a noise, a grab, a death...: everyone else gets on('ev', id, k, d)
//   net.food(op, n)       'eat' or 'donate' food; everyone gets on('food', n)
//   net.reset()           start the town over; everyone gets on('reset')
//   net.died(name)        my character died: the town's plaque gets the name; on('plaque', names)
//   net.remotes           Map id -> { id, name, snaps: [{ at, d }] }
//   net.sample(remote)    the remote's state 0.15 s in the past, blended between updates
//
// Offline (?offline, opened from a file, or inside a Claude artifact) it plays alone: the
// calls do nothing and you are the host.

const SEND_EVERY = 1 / 15, DELAY = 0.15, KEEP = 1.5;

export function createNet({ town = 'start', name = 'Wanderer', on = () => {} } = {}) {
  const net = {
    online: false, id: 'me', hostId: 'me', remotes: new Map(), name,
    isHost() { return !net.online || net.hostId === net.id; },
  };
  let ws = null, lastS = 0, lastM = 0, retry = 1;
  const offline = /[?&]offline\b/.test(location.search) || location.protocol === 'file:' ||
    /claudeusercontent|claude\.ai/.test(location.hostname);

  const send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

  net.connect = () => {
    if (offline) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws?town=${encodeURIComponent(town)}`);
    ws.onopen = () => { retry = 1; send({ t: 'hello', name: net.name }); if (document.hidden) send({ t: 'away', away: true }); };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      const now = performance.now() / 1000;
      switch (m.t) {
        case 'welcome':
          net.online = true; net.id = m.id; net.hostId = m.host;
          net.remotes.clear();
          for (const p of m.players) net.remotes.set(p.id, { id: p.id, name: p.name, snaps: p.d ? [{ at: now, d: p.d }] : [] });
          on('welcome', m); on('food', m.food); on('plaque', m.plaque);
          break;
        case 'join': net.remotes.set(m.id, { id: m.id, name: m.name, snaps: [] }); on('join', m.id, m.name); break;
        case 'bye': net.remotes.delete(m.id); on('bye', m.id); break;
        case 'host': net.hostId = m.id; on('host', m.id); break;
        case 's': {
          const r = net.remotes.get(m.id) || { id: m.id, name: '?', snaps: [] };
          net.remotes.set(m.id, r);
          r.snaps.push({ at: now, d: m.d });
          while (r.snaps.length > 2 && now - r.snaps[0].at > KEEP) r.snaps.shift();
          break;
        }
        case 'm': on('monsters', m.d); break;
        case 'ev': on('ev', m.id, m.k, m.d); break;
        case 'reset': on('reset'); break;
        case 'food': on('food', m.n); break;
        case 'plaque': on('plaque', m.names); break;
      }
    };
    ws.onclose = () => {
      const was = net.online;
      net.online = false; net.hostId = net.id;
      if (was) on('offline');
      setTimeout(net.connect, Math.min(10, retry *= 2) * 1000);
    };
  };

  net.sendState = (d) => {
    const now = performance.now() / 1000;
    if (now - lastS < SEND_EVERY) return;
    lastS = now; send({ t: 's', d });
  };
  net.sendMonsters = (d) => {
    const now = performance.now() / 1000;
    if (now - lastM < SEND_EVERY) return;
    lastM = now; send({ t: 'm', d });
  };
  net.event = (k, d) => send({ t: 'ev', k, d });
  net.saveTown = (d) => send({ t: 'town', d });   // (the host) the town's stores, stash, upgrades and gates
  net.reset = () => send({ t: 'reset' });      // start the town over, for everyone
  // a hidden tab is paused by the browser: say so, so someone who's playing runs the monsters
  document.addEventListener('visibilitychange', () => send({ t: 'away', away: document.hidden }));
  net.food = (op, n) => { if (net.online) send({ t: 'food', op, n }); else on('food', null, op, n); };
  net.died = (n) => { if (net.online) send({ t: 'died', name: n }); else on('died-offline', n); };

  // the remote's state DELAY seconds ago, blended between the two updates around then
  net.sample = (r) => {
    const s = r.snaps;
    if (!s.length) return null;
    const t = performance.now() / 1000 - DELAY;
    if (t <= s[0].at) return s[0].d;
    for (let i = 0; i < s.length - 1; i++) {
      const a = s[i], b = s[i + 1];
      if (t >= a.at && t <= b.at) {
        const f = (t - a.at) / Math.max(1e-3, b.at - a.at);
        return { ...b.d, x: a.d.x + (b.d.x - a.d.x) * f, y: a.d.y + (b.d.y - a.d.y) * f, z: a.d.z + (b.d.z - a.d.z) * f, yaw: b.d.yaw };
      }
    }
    return s[s.length - 1].d;
  };
  return net;
}
