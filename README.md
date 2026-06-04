# Round Duel Arcade

Reusable PartyKit foundation for fast 2-player multiplayer games.

## Live Links

- Arcade deployment: [round-duel-arcade.alaguvignesh1999.partykit.dev](https://round-duel-arcade.alaguvignesh1999.partykit.dev/)
- Current production Logo Tone deployment: [logo-tone-live.alaguvignesh1999.partykit.dev](https://logo-tone-live.alaguvignesh1999.partykit.dev/)

## What This Repo Is

`round-duel-arcade` is the separate multiplayer playground and framework repo.

It exists so the current Logo Tone production game can stay stable while new games are built on a reusable 2-player engine.

This repo is meant to be the home for:

- 2-player room creation and join flow
- reconnect-safe seat ownership
- spectator support
- phase-based round flow
- per-game adapters on top of one shared duel engine

## First Game

- `Logo Tone`

## Local Dev

```bash
npm install
npm run dev
```

Open the local PartyKit URL, choose a game, enter a room code, and join from two tabs or devices.

## Deploy

```bash
npm run deploy
```

## Architecture

- `party/server/core`
  Shared duel room engine, seat ownership, reconnect behavior, and phase coordination.
- `party/server/games`
  Game registry plus adapters that own game-specific rules and scoring.
- `party/server/games/logo-tone`
  First cabinet implementation using the shared engine.
- `public`
  Shared client shell plus the first playable game UI.

## Current Direction

The goal is to keep this repo focused on synchronous 2-player round-based games first.

Likely next additions:

- stronger lobby/game selection UX
- a second game adapter to prove the engine boundary
- cleaner replay and summary patterns across games
