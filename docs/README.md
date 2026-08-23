# Chombo-Rodriguez, Htun, Perez & Sengchareune — Mantis

CSC 667 Term Project — Spring 2026

Mantis is a multiplayer card game built with Express, EJS, TypeScript, PostgreSQL, and Server-Sent Events. Players join a lobby, start a match, take server-enforced turns, score or steal cards based on card color matches, and stay synchronized through live game-state updates.

## Deployed Game

https://term-project-chombo-rodriguez-htun-perez.onrender.com/

## Team Members

| Name                      | GitHub        | Email                     |
| ------------------------- | ------------- | ------------------------- |
| Khaterina Sengchareune    | @skhaterina   | ksengchareune@sfsu.edu    |
| Samantha Chombo-Rodriguez | @smunthe      | schomborodriguez@sfsu.edu |
| Thinzar Htun              | @ThinzarHtun  | thtun@sfsu.edu            |
| Damian Perez              | @banksybanksy | dperez52@sfsu.edu         |

## Local Development Setup

Requires PostgreSQL — see [PostgreSQL Setup](#postgresql-setup) below.
Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env
npm run migrate:up
npm run dev
```

The app runs locally at http://localhost:3000 by default.

## PostgreSQL Setup

### Install PostgreSQL

**macOS (Homebrew):**

```bash
brew install postgresql@17
brew services start postgresql@17
```

**Ubuntu / Debian:**

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

**Windows:** Download and run the installer from https://www.postgresql.org/download/windows/

### Create the Database

Open a terminal and run:

```bash
psql postgres
```

Then inside the `psql` prompt:

```sql
CREATE DATABASE term_project_dev;
\q
```

Then run migrations to create the tables:

```bash
npm run migrate:up
```

### Configure Your Environment

```bash
cp .env.example .env
```

Open `.env` and verify these values:

```bash
PORT=3000
DATABASE_URL=postgres://localhost:5432/term_project_dev
SESSION_SECRET=change-me
```

Use a real secret value for `SESSION_SECRET` outside local development.

### Verify the Database Connection

Start the server (`npm run dev`) and in another terminal run:

```bash
curl http://localhost:3000/health/db
```

Expected response: `{"status":"ok","db_time":"2026-..."}`

## Scripts

- `npm run dev` — Watch server TypeScript, watch client TypeScript, and run livereload for EJS/CSS/client JS changes
- `npm run build` — Build both server and client TypeScript
- `npm run build:server` — Compile server TypeScript into `dist/`
- `npm run build:client` — Bundle `src/client/*.ts` into `public/js/` with esbuild
- `npm start` — Run compiled server
- `npm run start:render` — Run pending migrations, then start the compiled server for Render
- `npm run migrate:up` — Run pending migrations
- `npm run migrate:down` — Roll back last migration
- `npm run test:api-game` — Run game API tests
- `npm run test:sse` — Run the SSE endpoint tests
- `npm run test:start-game` — Run the start-game setup tests
- `npm run test:turn-order` — Run turn-order tests
- `npm run lint` — Check for lint errors
- `npm run lint:fix` — Auto-fix lint errors
- `npm run format` — Format code with Prettier
- `npm run format:check` — Check Prettier formatting

## Render Deployment

- Deployed URL: https://term-project-chombo-rodriguez-htun-perez.onrender.com/
- Keep the Render build command as `npm run build` so builds stay compile-only.
- Use `npm run start:render` as the Render start command so pending migrations run before the app starts.
- Production Postgres connections use SSL automatically when `NODE_ENV=production`.
- Required Render environment variables: `DATABASE_URL`, `SESSION_SECRET`, and `NODE_ENV=production`.

## Game Features

- Account registration and login with Postgres-backed sessions.
- Lobby creation, joining, leaving before start, and live lobby updates.
- Server-authoritative turn order and action validation.
- Score and steal actions based on Mantis color matching rules.
- Postgres-backed match, player, card, score, tank, and chat state.
- Refresh/rejoin support: game pages reload state from the server instead of client memory.
- Match-scoped SSE channels so multiple games can run without sharing updates.
- Basic in-game chat, persisted with the match and broadcast over SSE.
- Winner detection when a score threshold is reached or the draw pile runs out.

## Known Limitations

- Disconnect handling currently relies on persisted state and rejoining the page; there is no explicit online/offline player indicator yet.
- Chat is functional but intentionally simple.
- UI polish is still being improved for the final video, especially dense gameplay layout and clearer action feedback.
- The current implementation is focused on normal gameplay and reasonable use; broader stress testing is still a final-pass task.

## Credits and Attribution

- Fonts: [Bebas Neue](https://fonts.google.com/specimen/Bebas+Neue) and [Inter](https://fonts.google.com/specimen/Inter) from Google Fonts.
- No third-party game artwork or card assets are currently used.
