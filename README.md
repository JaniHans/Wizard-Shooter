# web-game (Arcane Duel)

DOM-only multiplayer browser game prototype using Express and Socket.IO.

## Features
- Room-based lobby with host role and host-only game start.
- Host-selectable map before match start.
- Per-player 3-spell loadout selection in lobby (required before game start).
- Room chat.
- 2-4 player sessions.
- Server-authoritative movement simulation at `30` ticks/sec (`input:update` -> server tick -> `snapshot`).
- Server-authoritative combat and spell casting (`spell:cast` + snapshot-synced projectiles).
- Server-authoritative tile effects (damage, slow, teleport).
- Lives/respawn/ghost lifecycle (`3` lives, `1s` respawn delay, ghost movement after elimination).
- Client interpolation/smoothing for received snapshots.
- Shared map registry with multiple arenas and deterministic spawn assignment.
- In-memory session storage (no database/persistence).

## Tech Stack
- Node.js + Express (static hosting and HTTP server).
- Socket.IO (real-time multiplayer events).
- Vanilla JavaScript ES modules (client/server/shared).

## Requirements
- Node.js `18+` recommended.
- npm.

## Quick Start
1. Install dependencies:
```bash
npm install
```
2. Start the dev server:
```bash
npm start
```
3. Open:
```text
http://localhost:3000
```

Use a custom port with:

```bash
PORT=4000 npm start
```

## Available Scripts
- `npm start`: runs `nodemon server/server.js`.
- `npm test`: placeholder script (currently exits with failure).

## Controls
- Move: `W/A/S/D` or arrow keys.
- Dash: `Shift` while moving.
- Cast spell: left click.
- Cycle selected spell: `Q` / `E`.
- Toggle performance overlay: `F`.

## Room and Nickname Rules
- `roomId`: `3-20` characters, letters/numbers only (`^[a-zA-Z0-9]{3,20}$`).
- `nickname`: `2-15` characters, letters/numbers/spaces only (`^[a-zA-Z0-9 ]{2,15}$`).
- Max players per room: `4`.
- Minimum players to start game: `2`.

## Networking Overview
Main Socket.IO events:

- `join-room` (client -> server, callback ack).
- `player-joined` (server -> room).
- `player-left` (server -> room).
- `lobby-updated` (server -> room lobby sync).
- `lobby:set-map` (host -> server map selection).
- `lobby:set-spells` (player -> server 3-spell loadout selection).
- `start-game` (host -> server, callback ack on validation errors).
- `game-started` (server -> room, includes `mapId` and lobby spell selections).
- `chat-message` (client <-> server -> room).
- `input:update` (client -> server authoritative input).
- `snapshot` (server -> room authoritative state).
- `spell:cast` (client -> server authoritative cast request).
- `spell:cast:rejected` (server -> client fallback rejection event when no callback is supplied).

See `MDs/NETWORK-PROTOCOL.md` for the full protocol notes.

## Project Structure
```text
web-game/
├── server/
│   ├── server.js                    # Express + Socket.IO entry
│   └── service/
│       ├── broker.js               # event routing + room lifecycle
│       └── game-session/           # session state + tick simulation
├── public/
│   ├── index.html
│   ├── style.css
│   ├── script.js
│   ├── player.js
│   ├── map-renderer.js
│   └── modules/                    # lobby/chat/game/spells/etc
├── shared/
│   ├── constants.js
│   ├── movement.js
│   └── map.js
└── MDs/                            # design notes, protocol, roadmap
```

## Known Limitations
- No persistent storage; rooms disappear when empty/server restarts.
- No automated tests configured yet.
- Reconnect/resync flows are not fully implemented yet.
