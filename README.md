# Hercules: Twelve Tasks

A playable 2D action game of the Twelve Labors of Hercules — all 12 tasks, animated enemies, boss phases, combos, and fullscreen responsive play on mobile, tablet and PC.

![Menu](docs/screenshots/menu.png)
![Gameplay](docs/screenshots/gameplay.png)
![Victory](docs/screenshots/victory.png)
![Mobile](docs/screenshots/mobile.png)


## Stack
- **Frontend:** Next.js 15 (static export) + Tailwind CSS + Phaser 3 (single polished 2D game; Three.js code retained but not in main flow)
- **Backend:** HonoJS on Cloudflare Workers (`backend/`) — `/progress`, `/leaderboard`, `/ai/guide` (Workers AI with offline fallback hints)
- **Hosting:** Frontend → Cloudflare Pages (`out/`), Backend → Cloudflare Workers
- **Responsive:** mobile / tablet / PC (verified 360×740, 768×1024, 1280×720, 1920×1080, no horizontal overflow); canvas fits viewport height, touch buttons/joystick + keyboard
- **One mode:** menu → story intro → fight. Fullscreen on first interaction/Begin, responsive overlay HUD + touch controls. All 12 enemies animated sprite sheets.
- **Controls:** ←→/AD move · ↑/W jump ×2 · Space/J/click/tap ATK combo · K heavy · Shift dash · S block · P pause. Playtest: `node scripts/playtest-rebuild.mjs` (menu→victory keyboard, mobile touch, all 12 levels).

## Play
- Splash → Menu (how-to-fight card) → Level Select (12 Labors, locked until unlocked, ★/best score per labor)
- **Living combat, not sliding pictures:** Hercules and the lion/hydra/centaur use animated
  sprite sheets (`public/assets/sprites/`, 8 frames: idle, run/walk ×2, special/telegraph,
  attack, alt, hurt, victory/defeated) layered with procedural breathing, bob, squash-stretch,
  lean, landing squash and contact shadows. Enemies without a sheet use a procedural strip-warp
  rig (bend, crouch, leg-step, head sway) so they also move like living fighters.
- Controls (keyboard + on-screen touch buttons, every button functional):
  move ←/→ or A/D or ◀▶ · jump/double-jump ↑/W or ⬆ · 3-hit club combo Space/J or ⚔ ·
  heavy K or 🔥 (30 stamina) · dash-dodge Shift/L or 💨 (i-frames) · block S/↓ or 🛡 (¼ damage) ·
  pause P/Esc or ⏸ · restart R or 🔁 · mute M or 🔊 · Athena hint 🦉 · Levels
- Combat system: real range hitboxes, HP + stamina bars, damage numbers, hit-stop, screen shake,
  particles, synthesized WebAudio SFX, combo/score/coins/apples, poise-break stun, 3 boss phases
  (enrage + roar), win/lose screens with stats and 1–3 stars, next-labor flow
- Enemy AI state machine per mechanic: stalk/chase → crouch telegraph (flash + ❗) → attack →
  recover. Lion/bull pounce & close swipe (wall crash = stunned), hydra/harpy/medusa/cerberus
  spit volleys, centaur/pegasus dodge & leap, cyclops/minotaur/chimera ground slam (jump the shockwave)
- Progress (unlocks, stars, best scores, coins, XP) saved in `localStorage`
  (and POSTed to backend only if `NEXT_PUBLIC_API_URL` is set)

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000
# production check:
npm run build && npx serve out
```

## Deploy (not deployed yet)
Frontend (Cloudflare Pages):
```bash
npm run build
npx wrangler pages deploy out --project-name hercules-twelve-tasks
```
Backend (Cloudflare Workers):
```bash
cd backend && npm install && npx wrangler login && npm run deploy
# then rebuild frontend with the worker URL:
NEXT_PUBLIC_API_URL=https://hercules-backend.<your-subdomain>.workers.dev npm run build
```
Optional: create a KV namespace and uncomment `[[kv_namespaces]]` in `backend/wrangler.toml` for persistent progress/leaderboard; uncomment `[ai]` for Workers AI Athena hints (fallback hints work without it).

## Assets
Copied + resized/compressed PNGs only (no WebP) into `public/assets/` (~6 MB): 12 level environments, menu/poster, transparent character/enemy sprites from `~/workspace/hercules-game-assets/`.

## Gameplay systems (functional build)
- Phaser Arcade Physics: gravity, ground + 4 stone platforms, body collision, landing dust.
- Player: run (acceleration), variable jump, coyote time + jump buffer, double-jump (stamina), dash/dodge with i-frames + ghost trail, block (75% damage reduction, stamina cost).
- Combat: 3-hit light combo (J/Space), heavy attack (K), slash-arc hitboxes, knockback, poise-break stun, damage numbers, hit-stop, screen shake, particles.
- Enemy AI FSM: idle → chase → telegraph (❗ wind-up) → attack → recover, plus stunned. Boss phases at 66%/33% HP (faster, stronger, roar, pickup drop).
- Level mechanics: L1 Lion telegraphed charge (crashes into walls = stunned), L2 Hydra 3-way/5-way projectile spit, L3 Centaur Guardian fast leaps + dodges attacks. Medusa/Cerberus also ranged.
- Pickups: golden apples (score/coins) and hearts (+30 HP) on platforms. Score/XP/coins/combo/timer HUD, pause menu, mute, victory/defeat stats.
- Sound: fully synthesized WebAudio SFX (swing/hit/crit/jump/dash/block/roar/pickup/win/lose), no audio files.
- Controls: ←→/AD move · ↑/W jump (×2 double) · J/Space light · K heavy · L/Shift dash · S/↓ block. Touch buttons for every action.
