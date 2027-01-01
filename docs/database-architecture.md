# CAT CPN CLOUD Database Architecture

## Components

- `src/engine/storageEngine.js`: append-only file storage, replay, insert, find, update, delete and index integration.
- `src/engine/indexManager.js`: in-memory hash indexes.
- `src/databaseServer.js`: CAT CPN's native Node.js HTTP server (built on node:http, not Express) with a HMAC-authenticated internal API.
- `src/services/engineRuntime.js`: local development engine or remote signed-request client.
- `src/services/authService.js`: account storage and password hashing.
- `src/services/databaseService.js`: owner-scoped databases and records.

## Deployment

Run `npm run start:database` on a long-lived Node.js host with a persistent disk. Set `CAT_DATABASE_PATH` to a private directory and `CAT_ENGINE_SHARED_SECRET` to a random secret of at least 32 characters. The service listens on port 3100 by default and exposes `GET /health` plus the signed `POST /internal/execute` endpoint.

On the API gateway deployment, set `CAT_ENGINE_SERVER_URL` to the database server's HTTPS base URL and set `CAT_ENGINE_SHARED_SECRET` to the same secret. The gateway signs each request with HMAC-SHA256 over timestamp and exact request body. Never expose this secret to the browser. Limit inbound database-server traffic to the API gateway using network controls or a private tunnel where available.

The server initializes a private internal database for account and database metadata. Keep its internal endpoint inaccessible to arbitrary clients. The signed service API is a trust boundary: anyone with the shared secret can invoke engine operations, so protect and rotate the secret.

## Current limitations

- Append-only JSONL event log; no snapshots or log compaction yet.
- Hash indexes are in memory and index definitions are not durable across restarts.
- Locking is process-local; run only one database process against a data directory.
- Update/delete read-modify-write operations need stronger atomic concurrency control.
- No encryption-at-rest layer, replication, backup/restore workflow or audited migration tooling.
- Account registration needs email verification and account recovery before public launch.
- Storage quota accounting needs atomic enforcement under concurrent writes.

## Security rules

1. Derive owner IDs only from verified bearer tokens at the API gateway.
2. Never accept owner IDs from request bodies.
3. Use HTTPS between the gateway and database server.
4. Keep the database service secret out of client-side code and source control.
5. Restrict access to the database server to the gateway.
6. Keep database files outside the public web root and back them up separately.
7. Add security review and restore tests before accepting customer data.
