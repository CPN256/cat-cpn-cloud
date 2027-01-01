# CAT CPN Storage Server

`src/storageServer.js` runs the storage engine as a separate Node.js HTTP service on a persistent host.

## Start

Use Node.js 20 or newer and run:

```sh
npm install
npm run start:storage
```

Required environment:
- `CAT_STORAGE_SHARED_SECRET`: private random secret, at least 32 characters. It must match the value configured on the main CAT CPN API. Never commit or share it.
- `CAT_STORAGE_PATH`: directory on a durable attached disk. Example: `/var/lib/cat-cpn/storage`.
- `CAT_STORAGE_PORT`: listening port (default 3200).
- `HOST`: bind address (default `0.0.0.0`).

Configure the main API with:
- `CAT_STORAGE_SERVER_URL`: base URL of this storage server, such as `https://storage.example.net`.
- `CAT_STORAGE_SHARED_SECRET`: same private secret as the storage server.

## Health checks
- `GET /health` reports service state and uptime.
- `GET /ready` returns 200 only after storage initialization.

Only health and readiness are public. Storage operations are under `/internal/storage/*` and require HMAC signatures over HTTP method, exact request path, timestamp and body. The API service derives the owner ID from the validated account token and signs the internal request. Do not expose the shared secret to browsers or mobile clients.

## Internal operations
- `POST /internal/storage/files?folder=...`: binary upload; `X-CAT-Owner`, `X-CAT-Filename`, `X-CAT-Timestamp` and `X-CAT-Signature` headers required.
- `GET /internal/storage/files`: list, optionally filtered by folder.
- `GET /internal/storage/usage`: account quota usage.
- `GET /internal/storage/files/:fileId/download`: download.
- `DELETE /internal/storage/files/:fileId`: delete.

## Deployment notes

Run this service on a trusted persistent host with a durable disk and TLS termination. Restrict network access to the main API where possible. Back up `CAT_STORAGE_PATH` regularly. Do not deploy this storage process as a Vercel serverless function. The current first version buffers uploads/downloads up to 10 MiB and uses process-local locks; run a single storage process against its data directory. Multi-process shared-disk mode, streaming, backups automation and recovery tooling are not yet implemented.
## Container deployment

The repository also includes `Dockerfile.storage` and `compose.storage.yml`. On a persistent Linux host with Docker Compose installed, set the secret in the host environment (do not put it in Git), then run:

```sh
export CAT_STORAGE_SHARED_SECRET='your-private-random-secret-of-at-least-32-characters'
docker compose -f compose.storage.yml up -d --build
```

The Compose configuration creates a named persistent volume called `cat-cpn-storage-data`. Keep a backup of this volume. Put the service behind HTTPS/TLS and restrict inbound access to the main API where possible. The example maps port 3200 on the host; configure the firewall and reverse proxy before exposing it to the internet.
