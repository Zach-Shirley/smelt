# Smelt

**Status: Finished (v1.0, December 2026).** Playable on desktop and phones, installable, plays offline.

A forge puzzle. Every move slides all the ingots on the anvil at once. Two ingots of the same metal that touch fuse into the next metal up the ladder: Tin, Copper, Bronze, Iron, Steel, Cobalt, Silver, Gold, Platinum, Emberite, Sunsteel, Starmetal.

**Play:** https://smelt-forge.vercel.app · also in the [Foundry Arcade](https://foundry-arcade.vercel.app)

![Smelt board](docs/screenshot.png)

## How to play

- **Endless Forge**: keep fusing for a high score. The board saves between visits.
- **Commissions**: 12 handmade forge orders with slag stones that never move, small 3×3 molds, wide 5×5 hearths and move limits. Fewer moves earn more stars, and each order unlocks the next.
- **Hammer**: smash one ingot. You earn another each time you forge a new hottest metal from Silver up.
- Controls: arrow keys or WASD, swipe on touch screens, on-screen arrows on desktop, H for the hammer, R to restart, Esc for the menu.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5371
npm test
npm run build      # base "/"
BASE_PATH=/play/smelt/ npm run build   # or: npx vite build --base=/play/smelt/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. Otherwise the shell rewrites `/play/...` into a Windows path.

## How it works

Vite and TypeScript with no runtime dependencies. `src/engine.ts` holds the pure slide-and-fuse rules, including slag stones that split a row. `src/levels.ts` holds the commissions. Tiles are DOM elements moved with CSS transforms, and sparks are drawn on a canvas. All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`); there are no audio files. `build/pwa-plugin.ts` writes a service worker that precaches every built file relative to its own scope, so the same build works at `/` or under a sub-path.

## Verification

- `npm test`: unit tests for sliding, fuse-once rules, fusing from the leading edge, vertical moves, no-op moves, stones blocking slides and fuses, spawning never on stones, level data, and metal names.
- Headless Chromium (Playwright) script: keyboard and swipe moves, a forced Sunsteel fuse (toast, extra hammer), winning commission 1, level locking, service worker scope under `/play/smelt/`, an offline reload, and a 375×667 touch layout. No console errors.
- A separate AI agent play-tested the live site in a browser.
- Not tested: real iOS/Android devices, and how the music sounds on phone speakers. No human has judged the audio mix yet.

## Known limitations

- There's no undo.
- The commission move pars were set by estimate, not from human play data.
- High scores are stored per device (localStorage). There's no online leaderboard.

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. The tile-merge genre is a familiar mechanic; Smelt's own pieces are the forge theme, the metal ladder, slag stones, the hammer and the commission levels.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, levels, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.
