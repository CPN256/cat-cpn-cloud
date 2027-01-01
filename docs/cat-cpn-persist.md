# CAT CPN PERSIST

CAT CPN PERSIST is the first durable desired-state and recovery layer for CAT CPN CLOUD.

## What this version does

- Stores the intended state (running or stopped) of the CAT CPN Database and CAT CPN Storage services on the host's persistent filesystem.
- Writes state using a temporary file and atomic rename, with restrictive file permissions.
- Restores the saved desired state when the Host Agent starts.
- Makes the desired state and observed service state visible in the administrator dashboard.
- Reuses the existing allowlisted service supervisor and its bounded automatic restart policy.

## Dashboard and API

Open `/dashboard`, unlock with the administrator token, and inspect the **CAT CPN PERSIST** panel. The existing Start, Stop and Restart service actions also update the durable desired state.

Administrator-only endpoint (requires `x-cat-admin-token`):

- `GET /api/persist/status`

The Host Agent's corresponding endpoint is HMAC-authenticated and must remain private:

- `GET /internal/persist/status`

Service actions through `/api/os/services/action` update the saved desired state before applying the action.

## State location

By default, state is stored at:

- `/var/lib/cat-cpn/database/persist/services.json` in the combined Docker runtime.
- Otherwise under `CAT_PERSIST_STATE_PATH`, if explicitly configured.

Keep this path on a persistent volume and include it in backups. Do not expose the Host Agent port (3300) to the public internet.

## Important limits

This is a single-host first release. It supervises only the existing database and storage services; it does not yet deploy arbitrary Git repositories, run user-supplied commands, allocate compute across machines, or provide multi-node scheduling. It cannot create compute capacity. A powered-on host with persistent disk and a reliable network connection is still required.

The database and storage engines still have single-process coordination limitations. Before production use, add tested backup/restore procedures, stronger multi-process locking, monitoring/alerts, security review and recovery drills. Do not treat this prototype as production-hardened.
