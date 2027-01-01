# CAT CPN Storage Engine

CAT CPN Storage Engine is the first local persistent-object storage layer for CAT CPN CLOUD.

## Current prototype capabilities

- Stores file bytes as separate binary objects on a persistent filesystem.
- Stores owner-scoped metadata separately from file contents.
- Supports logical folders, upload, list, read, delete and storage usage.
- Enforces per-owner quotas and a default 10 MiB per-file limit.
- Generates opaque file IDs and SHA-256 checksums.
- Validates owner IDs, folder names and filenames to prevent path traversal.
- Uses restrictive directory/file permissions where supported and atomic metadata replacement.
- Uses in-process per-owner locks to serialize quota and metadata changes.

## Defaults

- Default quota: 100 MiB per owner.
- Maximum individual file: 10 MiB.
- Storage directory: CAT_STORAGE_PATH, or cat-data/storage.

## Important deployment limits

This is an early single-process prototype. It is not yet a public upload/download API. Do not expose it directly to the internet. Its locks do not coordinate multiple server processes, and quota metadata needs crash-recovery reconciliation if a process stops between object and metadata writes. Backups, encryption at rest, malware scanning, resumable uploads, streaming HTTP endpoints, audit logs and multi-host coordination are still required.

Use a persistent server disk. Vercel serverless local storage is ephemeral and must not be used as the permanent storage location.
