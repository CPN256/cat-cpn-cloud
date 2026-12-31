# CAT CPN CLOUD

CAT CPN CLOUD is a CAT CPN-owned software infrastructure project: API server, append-only database engine and cloud storage foundation.

## Current milestone
- Express API with security middleware and health checks.
- CAT CPN Database Engine using append-only JSONL files and replay on startup.
- Account authentication and owner-scoped database/record APIs now use the CAT CPN engine code.
- MongoDB/Mongoose dependency and old MongoDB models have been removed.
- GitHub Actions runs the automated Node.js test suite.

## Important deployment requirement

The database engine stores data on the server's filesystem. It must run on a persistent server with a persistent disk. Vercel serverless functions use ephemeral execution storage, so this project deliberately blocks database writes when running directly inside Vercel. Do not point customer traffic at the Vercel API until it is configured as a secure gateway to a separately running CAT CPN Database Server.

## Requirements
- Node.js 20 or newer
- A persistent filesystem for database files

## Run locally or on a persistent server
1. Install dependencies with `npm install`.
2. Set `JWT_SECRET` to a private random value of at least 32 characters.
3. Optionally set `CAT_DATABASE_PATH` to the directory where database files should live. Default: `./cat-data`.
4. Run `npm start` (or `npm run dev` during development).
5. Open `http://localhost:3000`.

Keep the database directory private and back it up. Never commit database files, `.env`, passwords or signing keys.

## API
- `GET /api/health` — server and storage-runtime status.
- `GET /api/info` — service identity and enabled capabilities.
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`.
- `POST /api/databases`, `GET /api/databases`.
- `POST /api/databases/:databaseId/collections/:collection/records`.
- `GET /api/databases/:databaseId/collections/:collection/records`.

## Engine status

This is an early single-process database engine, not yet a production database. It needs durable index definitions, snapshots/log compaction, crash recovery tests, multi-process coordination, backups, encryption at rest, audit logs, account verification/recovery, and security review before public customer data is stored.
