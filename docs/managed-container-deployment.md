# CAT CPN CLOUD: managed container deployment

CAT CPN CLOUD can run as one container on a managed container host. The provider supplies compute and a persistent disk; the CAT CPN application, database engine, object-storage engine, service manager and dashboard remain CAT CPN software.

## Runtime layout

- Public HTTP entry point: CAT CPN API and dashboard on port 3000.
- Private loopback services: database on 127.0.0.1:3100, storage on 127.0.0.1:3200, host agent on 127.0.0.1:3300.
- The runtime starts the host agent, waits for database and storage readiness, then starts the public API.
- Database and object files live under /var/lib/cat-cpn on the mounted persistent disk.

The database, storage and host-agent ports are not published. The dashboard controls services through the loopback-only host agent and HMAC authentication.

## Deploy using Render Blueprint

1. Connect the GitHub repository CPN256/cat-cpn-cloud to a managed Docker web service that supports persistent disks.
2. Render can read the included render.yaml Blueprint. Review the plan, persistent disk size and any charges with the account owner before creating resources.
3. Add five separate random secrets in the service environment: CAT_HOST_AGENT_SECRET, CAT_ENGINE_SHARED_SECRET, CAT_STORAGE_SHARED_SECRET, JWT_SECRET and CAT_OS_ADMIN_TOKEN. Each must be at least 32 characters. Never commit or share them in chat.
4. Deploy. The service health check is /api/health. Open /dashboard after deployment and enter the CAT_OS_ADMIN_TOKEN in the administrator access panel.
5. Keep the persistent disk attached. Configure backups before storing important data.

## Important boundaries

- This is a single-container, single-process prototype. Do not scale it horizontally or run multiple replicas against the same data directory.
- The file-based database and storage engines are not yet a production distributed database or object-storage cluster.
- The current engines do not provide automated off-site backups, multi-node replication, disaster recovery, or comprehensive audit logging.
- A persistent disk is essential. An ephemeral container filesystem will lose data when replaced.
- The hosting provider supplies the underlying machine/OS. CAT CPN supplies the cloud software stack. No Linux installation or shell access on the phone is required.
- Review pricing and account eligibility with a parent or guardian before creating a paid hosting resource.

## Local container test

Build and run with Docker on a computer or container host. Set all five secrets in the environment first, then run:

```sh
docker build -t cat-cpn-cloud .
docker run --rm -p 3000:3000 \
  -v cat-cpn-cloud-data:/var/lib/cat-cpn \
  -e CAT_HOST_AGENT_SECRET \
  -e CAT_ENGINE_SHARED_SECRET \
  -e CAT_STORAGE_SHARED_SECRET \
  -e JWT_SECRET \
  -e CAT_OS_ADMIN_TOKEN \
  cat-cpn-cloud
```
