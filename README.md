# Valence

A chemistry-themed tower-defense game that runs entirely in the browser. Unstable matter streams from inlets along fixed paths toward collectors — break it down with freely-placed towers before it leaks and costs you integrity.

## Install

```bash
npm ci
```

## Development

```bash
npm run dev
```

## Production build

```bash
npm run build
```

The static site is produced into `dist/`. Serve it with any static file server.

## Controls

| Action | Key/Mouse |
|--------|-----------|
| Build tower | Click shop item or press `1`–`7` |
| Place tower | Click legal spot on the board |
| Select tower | Click placed tower |
| Upgrade tower | `U` or click upgrade button |
| Sell tower | `S` or click sell button |
| Change targeting | `T` or click targeting control |
| Toggle inert priority | `I` or click inert-priority toggle |
| Start/send round | Click START ROUND or press `Space` |
| Pause (in-place) | Click pause in status bar or `Space` during round |
| Pause menu | `Esc` |
| Speed toggle | `F` or `+`/`−` |
| Mute | `M` or click mute control |
| Cancel build/select | `Esc` or right-click |

## The game

- **7 towers** across 3 damage types (energy, kinetic, nuclear) and 2 support auras
- **3 stackable traits** — bonded (extra bond pool), heavy (radioactive, energy-immune), inert (needs detection)
- **20-round campaign** with escalating difficulty, milestone bosses at rounds 10 and 20
- **Multiple maps** — single path (easy/curved), branching fork (medium/straight), triple separate paths (hard/curved)
- Twin-branch upgrades at tier III give each tower a unique identity
