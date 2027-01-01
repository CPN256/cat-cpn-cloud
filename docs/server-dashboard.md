# CAT CPN Server Dashboard

The dashboard is served at `/dashboard` by the CAT CPN API.

## Configure administrator access

Set `CAT_OS_ADMIN_TOKEN` in the persistent host's environment and in the API deployment environment. Use a unique random value with at least 32 characters. Do not commit it, put it in frontend source, or share it publicly.

The dashboard asks for the token and sends it in the `x-cat-admin-token` request header. The page keeps it in memory only and clears the input after connecting. The API compares the value using a timing-safe comparison. Requests without a valid token receive HTTP 401.

## What it monitors

The protected `GET /api/os/status` endpoint returns:
- Host platform, architecture and Node.js version.
- Process CPU estimate, process memory, system memory and disk statistics.
- Process uptime and host uptime.
- Health-check status for the CAT CPN database and storage services.

Set `CAT_DATABASE_HEALTH_URL` and `CAT_STORAGE_HEALTH_URL` if the services use different internal health URLs. Defaults are localhost ports 3100 and 3200.

## Important deployment boundary

This dashboard is a monitoring interface. It does not start, stop or restart services. Vercel functions are short-lived and cannot reliably supervise persistent database or storage processes. Those controls must be implemented in a separately authenticated control agent running on the persistent Linux host, with network access restricted to the API/dashboard service.

On Vercel, the dashboard can load, but its runtime and health checks describe the serverless function environment and may not represent the separate persistent host unless the health URLs are configured to reach that host securely. Do not expose unauthenticated internal health or control endpoints to the public internet.

## Environment variables

- `CAT_OS_ADMIN_TOKEN`: required for dashboard monitoring; minimum 32 characters.
- `CAT_DATABASE_HEALTH_URL`: optional database health URL.
- `CAT_STORAGE_HEALTH_URL`: optional storage health URL.
