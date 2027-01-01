# CAT CPN CLOUD

CAT CPN CLOUD is a CAT CPN-owned software infrastructure project: API server, append-only database engine and cloud storage foundation.

## Current architecture
- Express API and account authentication.
- CAT CPN Database Engine using append-only JSONL files and replay on startup.
- A separate CAT CPN Database Server process built on Node.js's native HTTP module, with authenticated internal requests and persistent storage.
- The API can use a local engine for development or a remote engine through signed service requests.
- MongoDB/Mongoose is not required.

## Run the database server
1. Use Node.js 20 or newer on a host with a persistent disk.
2. Install dependencies: `npm install`.
3. Set `CAT_DATABASE_PATH` to a private directory on the persistent disk.
4. Set `CAT_ENGINE_SHARED_SECRET` to a long, random private value (at least 32 characters).
5. Start the server with `npm run start:database`.
6. Check `/health` on port 3100 (or the configured `PORT`).

Keep the database directory and server private. Expose only HTTPS and restrict inbound access to the API gateway where the hosting platform permits it. Never commit database files, `.env`, passwords or signing keys.

## Connect the API gateway
Set these environment variables on the API deployment:
- `CAT_ENGINE_SERVER_URL`: the HTTPS base URL of the CAT CPN Database Server.
- `CAT_ENGINE_SHARED_SECRET`: the exact same private secret configured on the database server.

The API signs each internal request with HMAC-SHA256 and a short-lived timestamp. Do not put the shared secret in browser code or public frontend variables. After setting the variables, redeploy the API and test account registration, login, database creation and record operations.

## API
- `GET /api/health` — API and database connection configuration status.
- `GET /api/info` — service identity and capabilities.
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`.
- `POST /api/databases`, `GET /api/databases`.
- `POST /api/databases/:databaseId/collections/:collection/records`.
- `GET /api/databases/:databaseId/collections/:collection/records`.

## Development limitations
This is an early single-process database engine, not yet production-ready. It still needs durable indexes, snapshots/log compaction, crash recovery tests, multi-process coordination, atomic quotas, backups and restore, encryption at rest, audit logging and independent security review before public customer data is stored.
