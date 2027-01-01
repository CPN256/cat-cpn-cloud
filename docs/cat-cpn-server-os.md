# CAT CPN Server OS — Stage 1

CAT CPN Server OS is the management layer being developed for CAT CPN-owned infrastructure. It is application software that runs on a host operating system; it is not a Linux distribution or a replacement for the Linux kernel.

## Stage 1: host and service visibility

The first module, `src/os/serverOs.js`, gathers:
- Host platform, release, hostname, architecture and Node.js version.
- Runtime metrics from the existing runtime monitor.
- Health status for the CAT CPN Database Server and CAT CPN Storage Server.
- A combined healthy, degraded or offline service summary.

The module performs read-only health checks. It does not execute shell commands, change host settings, expose a public administration endpoint, or modify data.

## Configuration

Optional local health-check URL overrides:
- `CAT_DATABASE_HEALTH_URL` (default `http://127.0.0.1:3100/health`)
- `CAT_STORAGE_HEALTH_URL` (default `http://127.0.0.1:3200/health`)

The health-check timeout is 2.5 seconds per service. The module uses Node.js built-in fetch and requires Node.js 20 or later.

## Run tests

```sh
npm test
```

## Next stages

1. Add a protected local administration API.
2. Add explicit service lifecycle controls with allowlisted services.
3. Add persistent configuration and audit logs.
4. Add secure remote administration only after authentication, authorization, TLS and recovery controls are tested.
5. Build a web dashboard for host and service status.

A Linux host and persistent disk are still required to run the database and storage services continuously. Vercel serverless storage is not a substitute for that host.
