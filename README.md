# Round Duel Arcade

PartyKit foundation for fast 2-player multiplayer games.

## What This Repo Is

`round-duel-arcade` is a separate codebase from the current Logo Tone deployment.

It is meant to be the reusable home for:

- 2-player room creation
- reconnect-safe seat ownership
- spectator support
- phase-based round flow
- game adapters that plug into one shared duel engine

## First Game

- `Logo Tone`

## Local Dev

```bash
npm install
npm run dev
```

Open the local PartyKit URL, choose a game, enter a room code, and join from two tabs.

## Architecture

- `party/server/core`: generic room/session engine
- `party/server/games`: game registry and game adapters
- `public`: shared client shell plus per-game rendering logic
