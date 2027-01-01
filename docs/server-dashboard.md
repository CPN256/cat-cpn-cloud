# CAT CPN Server Dashboard and Host Agent

The styled dashboard is served at `/dashboard`. It displays live host telemetry and provides service controls when the authenticated host agent is reachable.

## Architecture

- The dashboard calls the CAT CPN API.
- The API authenticates the administrator with `CAT_OS_ADMIN_TOKEN`.
- The API signs requests to the host agent using HMAC-SHA256 and `CAT_HOST_AGENT_SECRET`.
- The host agent verifies timestamp, nonce and signature, then accepts only fixed actions for the `database` and `storage` services.
- The host agent uses the existing service manager to start, stop and restart the two fixed Node.js services. It does not accept shell commands, executable paths or arbitrary process arguments.

The host agent is a persistent Linux process. Do not run it as a Vercel function.

## API deployment environment

Configure these variables in the CAT CPN API deployment:
- `CAT_OS_ADMIN_TOKEN`: unique random secret, at least 32 characters. Used by the dashboard administrator.
- `CAT_HOST_AGENT_URL`: HTTPS base URL that securely routes to the host agent, for example an HTTPS hostname provided by a private tunnel or reverse proxy.
- `CAT_HOST_AGENT_SECRET`: private random secret of at least 32 characters. It must exactly match the value on the Linux host.

Do not put either secret in frontend code, Git, a URL, or a public issue. The dashboard keeps the admin token in page memory only and sends it in the `x-cat-admin-token` header. The API uses timing-safe comparison.

## Linux host environment

On the persistent Linux host, set:
- `CAT_HOST_AGENT_SECRET`: same value as the API deployment.
- `CAT_ENGINE_SHARED_SECRET`: private random value of at least 32 characters for the database engine.
- `CAT_STORAGE_SHARED_SECRET`: private random value of at least 32 characters for the storage service.
- `CAT_DATABASE_PATH`: persistent directory for database data.
- `CAT_STORAGE_PATH`: persistent directory for stored objects.

Then install dependencies and start the host agent from the repository root:

```sh
npm install
npm run start:agent
```

The agent listens on `127.0.0.1:3300` by default and starts the database and storage services automatically. Keep the default loopback bind when using a local reverse proxy or tunnel. Do not expose port 3300 directly to the public internet. Run the agent under a process supervisor such as systemd so it starts after reboot and is restarted if it exits.

To disable automatic startup of managed services, set `CAT_AGENT_AUTOSTART=false`. The dashboard can then start them manually.

## Secure network connection

The API deployment must be able to reach the host agent over HTTPS. A private network connector, authenticated tunnel or reverse proxy can provide this route while the agent remains bound to loopback. Restrict the route to the API service where possible. HMAC authentication remains required even behind the tunnel. Do not use plain HTTP from a production API deployment.

The agent's `GET /health` endpoint returns only basic liveness. The signed internal endpoints are:
- `GET /internal/status`
- `POST /internal/services/action` with JSON `{"service":"database","action":"restart"}` (or the storage service and start/stop actions).

## Dashboard controls and safety

The dashboard supports start, stop and restart for the two allowlisted services. Stop/restart prompts warn that connected applications may be interrupted. Service manager state is in memory and is reset if the host agent itself restarts. A production hardening pass should add durable service-state reconciliation, audit logging and stronger operator roles before multi-user administration.

## Monitoring details

The host agent returns:
- Host platform, architecture, Node.js version and uptime.
- Process CPU estimate and memory.
- System memory and disk availability.
- Managed service state and restart counters.

The host agent's disk monitor uses `CAT_DATABASE_PATH` (or its default directory). Keep database and storage data on persistent volumes with backups.

## Deployment boundary

Vercel is the public API/dashboard layer; it does not host the persistent database or storage processes. The host agent must run on the persistent Linux server. A successful dashboard deployment alone does not mean the agent is installed or connected. Until `CAT_HOST_AGENT_URL` and the matching secret are configured, the dashboard remains in monitoring-only mode.
