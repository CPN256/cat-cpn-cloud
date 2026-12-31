# CAT CPN Database Engine

CAT CPN's own database engine is being developed in this repository. Version 0.1 is an append-only JSON Lines (JSONL) storage prototype written in Node.js. It does not require MongoDB, Firebase, Supabase, or another database server.

## Current prototype
- Creates isolated database files.
- Stores records as append-only events and rebuilds the current record view by replaying the log.
- Supports insert, equality-filtered find, update and delete.
- Adds in-memory hash indexes for selected collection fields; stale indexes are rebuilt after writes.
- Checks database ownership before record operations.
- Limits individual documents to 256 KB and query results to 500 records.
- Uses restrictive file permissions where supported.

## Important deployment requirement
The engine writes to a persistent local filesystem. A normal Vercel serverless function filesystem is ephemeral and cannot be the durable home of this database. Run the engine in a long-lived CAT CPN server with a persistent disk/volume. The Vercel API can later communicate with that CAT CPN service over an authenticated private API. This is still CAT CPN's own database engine; the persistent disk is infrastructure, not a third-party database product.

## Not production-ready yet
This prototype is a foundation, not a production database. Indexes currently live in process memory and are rebuilt when a query follows a write; index definitions are not yet durable across process restarts. Before customer data is accepted, implement and test: crash-safe transaction boundaries, atomic update events, process-wide locking or single-writer enforcement, checksums, snapshots/compaction, indexes, replication, backups and restore, encryption at rest, audit logs, quotas, monitoring and recovery from disk failure. The first version uses a single-process file lock and full log replay for queries, so it is intended for development and controlled testing only.
