# Lullabye

A co-op survival horror game in the browser. PS1 look, permadeath, a shared food store, and things in the fog that hunt by sound.

One gatehouse town and a 400 m road out of it: the outskirts and railway, an outpost halfway to nowhere, deep woods, a farm, the works (you go through it), the marsh, and a second town's shut gate. The question it answers is whether the Lullaby's rules are scary and fair. The full design lives in the concept doc.

## Play

- **W A S D** walk, **Shift** sprint (loud), **C** crouch (quiet)
- **G** throw a stone: it makes a noise where it lands
- **Left click** attack (tap: quick, hold: heavy), **right click** block, **Space** jump, **hold V** zoom
- **F** use (food store, shop, plaque, caches on the road; hold at the outer gate to crank it open), **Q / E** peek round corners (you stay hidden)
- **Tab** or **I** your pack (drag, **R** turns, double-click wears or uses), **Z** swaps weapon, **X** your lantern or torch
- hold **H** to look at your hand: the more it shakes, the worse your nerves. Fires steady them
- **N** noise rings and what the Lullaby is doing, **O** your stats

Headphones help: the song tells you where it is. It hears well and sees badly. If it lifts someone up, make a noise nearby to make it drop them.

## Run it

```
npm install
npm start          # builds, then wrangler dev on http://localhost:8787
npm test           # the Lullaby's rules, no browser needed
```

`?offline` plays alone without the server. `?town=test` joins a separate town.

## How it's built

Same setup as ORCA:

- `worker/index.js`: a Cloudflare Worker. Each town is a Durable Object that relays positions, keeps the food store (it drains only while people are online) and the plaque of the fallen.
- `js/net.js`: the client side. The earliest player in a town runs the monsters and sends them to everyone.
- `js/lullaby.js`: the Lullaby's rules, pure functions, tested in `test/`.
- `js/world.js`, `js/audio.js`, `js/main.js`: the grey-box world, the sound, the game.
- `build.mjs`: bundles into `dist/`, which Cloudflare serves. Also writes `dist/single.html` for previews.
- `tools/sounds/`: ElevenLabs sound pipeline. Add prompts to `prompts.json` and run the **Make sounds** workflow (needs the `ELEVENLABS_API_KEY` repo secret).

Deploy: connect the repo in Cloudflare (Workers & Pages, Import repository). A commit with `[skip ci]` in the message doesn't deploy.
