# CAT CPN PERSIST connection setup

This guide connects the Vercel-hosted PERSIST control panel to a CAT CPN CLOUD node running on a persistent Linux host.

## Architecture

- Vercel runs the PERSIST website and authenticated API proxy.
- A persistent Linux host runs the CAT CPN Host Agent, database engine and storage server.
- The Host Agent listens on loopback by default (127.0.0.1:3300).
- An HTTPS reverse proxy exposes the Host Agent through a protected public hostname.
- The Vercel API signs each request with HMAC-SHA256. The host agent verifies the signature, timestamp and one-time nonce.

Vercel is not the persistent compute host. Do not run the database or storage processes as background services on Vercel.

## 1. Prepare the persistent host

Deploy the self-hosted node using [self-hosted-cloud-node.md](./self-hosted-cloud-node.md). Keep the Host Agent bound to loopback:

```env
CAT_HOST_AGENT_BIND=127.0.0.1
CAT_HOST_AGENT_PORT=3300
```

Keep ports 3100, 3200 and 3300 private. Only the HTTPS reverse proxy should be reachable from the internet.

## 2. Configure HTTPS reverse proxy

Create a dedicated hostname such as `agent.example.com` and configure a TLS reverse proxy to forward requests to `http://127.0.0.1:3300`.

The proxy must preserve the HTTP method, request path and the following headers:

- `x-cat-timestamp`
- `x-cat-nonce`
- `x-cat-signature`

Do not rewrite paths. The public health check should be available at `https://agent.example.com/health`. The internal signed routes must be forwarded unchanged.

Restrict access at the firewall so the Host Agent's local port is never directly exposed. Use a valid TLS certificate.

## 3. Configure Vercel environment variables

In the Vercel project settings, set these server-side environment variables for Production:

- `CAT_HOST_AGENT_URL=https://agent.example.com`
- `CAT_HOST_AGENT_SECRET` = the same private random secret configured on the host agent
- `CAT_OS_ADMIN_TOKEN` = a separate private administrator token

The shared HMAC secret and administrator token must each be at least 32 characters. Generate unique random values; never reuse the same value for both. Do not put either value in frontend code, GitHub commits, screenshots or public messages.

Configure the host with the matching `CAT_HOST_AGENT_SECRET`. Restart the host agent after changing it. Set the Vercel variables in the Production environment and redeploy the project so the serverless API receives them.

## 4. Check the connection

1. Open `/persist` on the deployed CAT CPN CLOUD site.
2. Enter the administrator token in the page. It is held in page memory only.
3. Select **Connect securely**.
4. The diagnostics API checks whether the host URL is configured, whether HTTPS is used, whether the Host Agent responds, round-trip time, database and storage process states, and PERSIST saved state.
5. If the agent is unavailable, check the reverse proxy, TLS certificate, host firewall, agent logs and matching HMAC secret.

## 5. Expected results

- **Host reachable:** the signed request reached the Host Agent and it returned a valid status response.
- **HTTPS:** the configured remote endpoint uses HTTPS.
- **Database / Storage running:** the Host Agent reports the service process as running.
- **In sync:** the actual service state matches the saved desired state.

A successful connection check does not prove that the node is production-hardened or highly available. This is currently a single-node system.

## Security notes

- Never expose ports 3100, 3200 or 3300 directly to the public internet.
- Never disable HMAC authentication or timestamp/nonce checks.
- Do not share secrets in chat or commit them to GitHub.
- Use a firewall and HTTPS reverse proxy. Consider source-IP restrictions or a private network tunnel where practical.
- Rotate secrets if they may have been exposed.
- Keep backups of database, storage and PERSIST state files.
