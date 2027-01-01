# CAT CPN Service Manager

The Service Manager starts and supervises the fixed CAT CPN Database Server and CAT CPN Storage Server processes.

## Start both services

```sh
npm run start:managed
```

This starts `src/databaseServer.js` and `src/storageServer.js` as separate Node.js child processes.

The manager uses fixed script paths, no shell, inherited environment variables, bounded exponential restart delays, and a restart limit. It sends SIGTERM on shutdown and escalates to SIGKILL after ten seconds if a child does not exit.

## Required configuration

Set these private environment variables on the host before starting:
- `CAT_ENGINE_SHARED_SECRET`: private value of at least 32 characters.
- `CAT_STORAGE_SHARED_SECRET`: private value of at least 32 characters.

Configure persistent data directories on the host. Never put secrets in source control or expose them in a browser.

## Current limitations

- This is a local process manager, not a full init system or remote admin API.
- It manages only the two hard-coded CAT CPN services; it does not accept arbitrary command or script paths.
- Child processes share the host user permissions and environment.
- A persistent Linux host and persistent disk are required for continuous operation.
- Process supervision does not replace backups, monitoring alerts, firewall rules, TLS, or service-level security reviews.

## Tests

```sh
npm test
```
