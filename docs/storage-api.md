# CAT CPN Storage API

The authenticated storage API is mounted in the main Express application. It uses the CAT CPN Storage Engine and derives the storage owner from the verified bearer token (`req.user.sub`); clients cannot select another owner.

## Endpoints

All endpoints require `Authorization: Bearer <CAT CPN account token>`.

### Upload

`POST /api/storage/files?folder=Documents`

Send file bytes as the raw request body. Supported content types include application/octet-stream, application/pdf, image, audio, video and plain text. Set `X-CAT-Filename` to the URL-encoded filename. Maximum upload size is 10 MiB. Success returns HTTP 201 and file metadata.

### List files
`GET /api/storage/files` with an optional `folder` query parameter.

### Usage
`GET /api/storage/usage` returns used bytes, quota, remaining bytes and file count.

### Download
`GET /api/storage/files/:fileId/download` returns an attachment. Ownership is checked against the authenticated account.

### Delete
`DELETE /api/storage/files/:fileId` deletes only a file owned by the authenticated account and returns HTTP 204.

## Limits and deployment

- Default per-account quota: 100 MiB.
- Maximum individual file: 10 MiB.
- Default folder: `root`.
- File IDs are opaque UUIDs.
- The current engine reads downloads into memory and uses process-local locks. It is an initial single-process implementation, not a distributed storage cluster.
- Storage API deliberately returns HTTP 503 on Vercel/AWS Lambda because local filesystem storage is not durable across serverless invocations. Deploy the storage service on a persistent host with a durable attached disk and set `CAT_STORAGE_PATH` to that disk location.
- Keep the storage directory private and back it up. Do not place it in a public static directory.
- Before production or multi-instance use, add streaming upload/download, cross-process locking, orphan-object reconciliation, backups, malware scanning and operational monitoring.