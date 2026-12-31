# CAT CPN CLOUD Database Architecture

## Direction

CAT CPN CLOUD is building its own database engine and file format. It no longer requires MongoDB or Mongoose. The engine is an append-only JSONL event store with replay on startup and owner-scoped database access.

## Runtime layout

- `src/engine/storageEngine.js`: append-only file storage, replay, insert, find, update, delete and index integration.
- `src/engine/indexManager.js`: in-memory hash indexes.
- `src/services/engineRuntime.js`: initializes the engine and a private internal system database.
- `src/services/authService.js`: stores account records in the internal database and hashes passwords with bcrypt.
- `src/services/databaseService.js`: creates owner-scoped databases and stores collection records through the engine.

The internal system database stores account and database metadata. User databases have their own JSONL files. Every user-database operation checks the authenticated owner ID against the metadata in that file.

## Persistent deployment requirement

The engine must run as a long-lived Node.js process on a server with a persistent filesystem. Vercel serverless filesystem storage is ephemeral and cannot safely host the database. The runtime therefore blocks engine access in Vercel/AWS Lambda contexts. The next deployment stage is a separately hosted CAT CPN Database Server with persistent disk, plus a private authenticated gateway from the Vercel API. Do not expose the engine's internal system database or service credentials publicly.

Set `CAT_DATABASE_PATH` to the private database directory. Keep that directory outside the public web root and restrict filesystem permissions. Backups must be stored separately from the live database directory.

## Current limitations

- Append-only JSONL event log; no snapshots or log compaction yet.
- Hash indexes live in memory; index definitions are not yet durable across restarts.
- Locking is process-local only. Multiple server processes or hosts are not safe.
- Update/delete read-modify-write operations need stronger atomic concurrency control.
- No encryption-at-rest layer, backup/restore workflow, replication, distributed consensus or audited migration tooling.
- Account registration needs email verification, account recovery and abuse protections before public launch.
- Storage quota accounting is an initial implementation and needs atomic enforcement under concurrent writes.

## Security rules

1. Derive owner IDs only from verified bearer tokens.
2. Never accept owner IDs from request bodies.
3. Check ownership for every operation against the database file metadata.
4. Enforce record-size and API rate limits.
5. Keep the internal system database private.
6. Keep signing keys and service credentials outside source control.
7. Add security review, backups and restore tests before accepting customer data.

## Next milestones

1. Build the persistent CAT CPN Database Server runtime and authenticated private API.
2. Route Vercel API requests to that server without exposing its internal credentials.
3. Add snapshots, durable indexes, checksums, recovery and log compaction.
4. Add atomic quotas, multi-process safety, backups and restore tests.
5. Add a developer dashboard, API keys, usage reporting and object storage.
