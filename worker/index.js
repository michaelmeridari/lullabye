// The server, on Cloudflare Workers (as ORCA): serves the game's files and runs each town's room,
// a Durable Object every player connects to by WebSocket at /ws?town=<name>.
//
// The room is deliberately thin. It keeps:
//   - who is here, and each player's latest state, relayed to everyone else (15 times a second)
//   - who the host is: the player who has been here longest. The host's game runs the monsters
//     and sends their state ('m'); everyone else draws it. If the host leaves, the next in line
//     takes over (everyone is told with 'host').
//   - the town's food store, which drains only while people are playing (scaled by how many),
//     and the memorial plaque (the names of the dead). Both are kept in storage.
// Events (noises, grabs, deaths) are relayed as they come: 'ev'.
//
// Messages, client to room:  hello {name}, s {d}, m {d} (host only), ev {k, d}, away {away}, town {d} (host only),
//                            food {op: 'eat' | 'donate', n}, died {name}, reset {}
// Room to client:            welcome {id, now, host, players, food, plaque}, join {id, name},
//                            bye {id}, s {id, d}, m {d}, ev {id, k, d}, host {id}, food {n},
//                            plaque {names}, reset {}
import { DurableObject } from 'cloudflare:workers';

const TOWNS = ['start', 'test', 'dev'];          // a typo can't make a new town for good
const TOWN_RE = /^[a-z0-9-]{1,24}$/;
const MAX_PLAYERS = 8;
const MSG_MAX = 4000;
const FOOD_MAX = 100, FOOD_START = 60;
const DRAIN_EVERY_MS = 60_000, DRAIN_PER_PLAYER = 0.5;  // per minute, per player online
const PLAQUE_MAX = 200;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a websocket', { status: 426 });
      const town = (url.searchParams.get('town') || 'start').toLowerCase();
      const allowed = String(env.TOWNS || '').split(',').map((w) => w.trim()).filter(Boolean);
      if (!TOWN_RE.test(town) || !(TOWNS.includes(town) || allowed.includes(town) || allowed.includes('*'))) return new Response('no such town', { status: 404 });
      const stub = env.TOWN.get(env.TOWN.idFromName(town));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

export const cleanName = (s) => String(s || '').replace(/[^\p{L}\p{N} '.-]/gu, '').trim().slice(0, 24) || 'Wanderer';

export class Town extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.latest = new Map();      // id -> latest state (not written to the attachment every time)
    this.seen = new Map();        // id -> when they last sent their state (a playing game sends it several times a second)
    this.lastHost = null; this.lastSweep = 0;
    ctx.blockConcurrencyWhile(async () => {
      this.food = (await ctx.storage.get('food')) ?? FOOD_START;
      this.plaque = (await ctx.storage.get('plaque')) ?? [];
      this.town = (await ctx.storage.get('town')) ?? null;   // the host's save of the town: stores, stash, upgrades, gates
    });
  }

  async fetch() {
    if (this.ctx.getWebSockets().length >= MAX_PLAYERS) return new Response('this town is full', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id: crypto.randomUUID().slice(0, 8), name: 'Wanderer', joined: false, at: Date.now() });
    return new Response(null, { status: 101, webSocket: client });
  }

  live() { return this.ctx.getWebSockets().map((w) => [w, w.deserializeAttachment()]).filter(([, a]) => a && a.joined); }
  // the host: whoever has been here longest, among those actually playing (a hidden tab's game is paused by the
  // browser, so it can't run the monsters); if everyone is away, the longest-here anyway
  // and only someone whose game is actually sending (a dropped connection or a frozen tab goes quiet)
  host() {
    const now = Date.now(), l = this.live().sort((a, b) => a[1].at - b[1].at), here = l.filter(([, a]) => !a.away);
    const active = here.filter(([, a]) => now - (this.seen.get(a.id) ?? a.at) < 5000);
    return (active[0] || here[0] || l[0] || [])[1]?.id ?? null;
  }
  // after each state message: has the host changed (someone went quiet)? And now and then, drop connections that
  // have said nothing for a minute (left over from a closed tab or a dropped network)
  checkHost() {
    const now = Date.now();
    if (now - this.lastSweep > 10000) {
      this.lastSweep = now;
      for (const [w, a] of this.live()) if (now - (this.seen.get(a.id) ?? a.at) > 60000) this.gone(w);
    }
    const h = this.host();
    if (h !== this.lastHost) { this.lastHost = h; this.broadcast({ t: 'host', id: h }); }
  }
  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* closing */ } }
  broadcast(msg, except) {
    const text = JSON.stringify(msg);
    for (const [w] of this.live()) if (w !== except) this.send(w, text);
  }

  async webSocketMessage(ws, raw) {
    try { await this.onMessage(ws, raw); } catch (e) { console.error('room: message failed:', e && e.stack || e); }
  }

  async onMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MSG_MAX) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    const me = ws.deserializeAttachment();
    if (!me) return;
    if (m.t === 'hello') {
      const first = !me.joined;
      me.name = cleanName(m.name); me.joined = true;
      ws.serializeAttachment(me);
      const players = this.live().filter(([w]) => w !== ws).map(([, a]) => ({ id: a.id, name: a.name, d: this.latest.get(a.id) || null }));
      this.send(ws, { t: 'welcome', id: me.id, now: Date.now(), host: this.host(), players, food: this.food, plaque: this.plaque, town: this.town });
      if (first) this.broadcast({ t: 'join', id: me.id, name: me.name }, ws);
      this.lastHost = this.host(); this.broadcast({ t: 'host', id: this.lastHost });
      await this.armDrain();
      return;
    }
    if (!me.joined) return;
    switch (m.t) {
      case 's':
        if (m.d && typeof m.d === 'object') { this.latest.set(me.id, m.d); this.seen.set(me.id, Date.now()); this.broadcast({ t: 's', id: me.id, d: m.d }, ws); this.checkHost(); }
        break;
      case 'm':        // monsters: only the host's word counts
        if (me.id === this.host() && m.d) this.broadcast({ t: 'm', d: m.d }, ws);
        break;
      case 'town':     // the host saves the town's state (small, and only when it changed)
        if (Date.now() - (this.resetAt || 0) > 4000 && me.id === this.host() && m.d && typeof m.d === 'object' && JSON.stringify(m.d).length < 1500) { this.town = m.d; await this.ctx.storage.put('town', m.d); }
        break;
      case 'away': {   // their tab was hidden (or shown again): the host may change
        const before = this.host();
        me.away = !!m.away; ws.serializeAttachment(me);
        const after = this.host();
        if (after !== before) { this.lastHost = after; this.broadcast({ t: 'host', id: after }); }
        break;
      }
      case 'ev':
        if (typeof m.k === 'string' && m.k.length < 24) this.broadcast({ t: 'ev', id: me.id, k: m.k, d: m.d ?? null }, ws);
        break;
      case 'food': {
        const n = Math.max(0, Math.min(20, Number(m.n) || 0));
        if (m.op === 'eat') this.food = Math.max(0, this.food - n);
        else if (m.op === 'donate') this.food = Math.min(FOOD_MAX, this.food + n);
        else break;
        await this.ctx.storage.put('food', this.food);
        this.broadcast({ t: 'food', n: this.food });
        break;
      }
      case 'reset':    // start the town over: full stores, no upgrades, gates whole, a clean plaque. Everyone reloads.
        this.resetAt = Date.now(); this.food = FOOD_START; this.plaque = []; this.town = null;
        await this.ctx.storage.delete(['town', 'plaque']); await this.ctx.storage.put('food', this.food);
        this.broadcast({ t: 'reset' });
        break;
      case 'died': {
        this.plaque.push({ name: cleanName(m.name), at: Date.now() });
        if (this.plaque.length > PLAQUE_MAX) this.plaque.splice(0, this.plaque.length - PLAQUE_MAX);
        await this.ctx.storage.put('plaque', this.plaque);
        this.broadcast({ t: 'plaque', names: this.plaque });
        break;
      }
    }
  }

  async webSocketClose(ws) { this.gone(ws); }
  async webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const me = ws.deserializeAttachment();
    try { ws.close(); } catch (e) { /* already */ }
    if (!me) return;
    this.latest.delete(me.id);
    me.joined = false; ws.serializeAttachment(me);
    this.broadcast({ t: 'bye', id: me.id });
    this.lastHost = this.host(); this.broadcast({ t: 'host', id: this.lastHost });
  }

  // the food store drains while people play: one alarm a minute while anyone is here
  async armDrain() {
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + DRAIN_EVERY_MS);
  }
  async alarm() {
    const n = this.live().length;
    if (!n) return;               // nobody here: the store waits for them
    this.food = Math.max(0, this.food - DRAIN_PER_PLAYER * n);
    await this.ctx.storage.put('food', this.food);
    this.broadcast({ t: 'food', n: this.food });
    await this.ctx.storage.setAlarm(Date.now() + DRAIN_EVERY_MS);
  }
}
