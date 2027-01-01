# CAT CPN CLOUD — Self-hosted cloud node

CAT CPN CLOUD is designed to run its own API, database engine, object storage engine and host/service manager together as one deployable node. This deployment bundle does not depend on MongoDB or a third-party database/storage service.

## What this provides

- One CAT CPN CLOUD application container.
- The CAT CPN API and dashboard on port 3000.
- The CAT CPN Database Server and Storage Server as managed internal services.
- Persistent Docker volumes for database and object data.
- Automatic container restart after host reboot (when the container engine starts).
- Internal database, storage and host-agent ports are not published to the network.

## Hardware boundary

The software belongs to CAT CPN, but it must run on a computer that remains powered and connected to the internet. A phone can be used to develop and administer the project, but it is not a dependable always-on production host. Vercel can continue to serve the existing dashboard/API deployment, but its serverless filesystem must not be treated as the persistent database or object store.

## Deploy the CAT CPN node

1. Use a machine you own or are authorized to administer, with Docker Engine, the Docker Compose plugin and Node.js 20 or newer installed.
2. Clone this repository onto that machine.
3. From the repository folder, run `node scripts/init-node-env.js`. It creates a private `.env` file containing five independently generated secrets. It refuses to overwrite an existing `.env` file and does not print the secret values.
4. Keep `.env` private. It is ignored by Git. Never paste its contents into chat, commit it, or put the values in browser code.
5. Start the node with `docker compose -f compose.yml up -d --build`.
6. Check logs with `docker compose -f compose.yml logs -f` and health with `docker compose -f compose.yml ps`.
7. Route a domain to port 3000 through a trusted HTTPS reverse proxy. Do not expose internal service ports 3100, 3200 or 3300.
8. Open `https://YOUR-DOMAIN/persist` and enter the `CAT_OS_ADMIN_TOKEN` value from the private `.env` file to inspect PERSIST on this node.

The Compose file uses named persistent volumes `cat-cpn-cloud-database` and `cat-cpn-cloud-storage`. Back them up before upgrades or migrations. Removing the container does not remove named volumes; deleting volumes can permanently delete data.

## Important current limitations

This is an early single-node prototype, not production-hardened cloud infrastructure. The JSONL database and storage engines use process-local coordination and are not safe for multiple nodes sharing the same data. Backups, restore drills, log compaction, durable index definitions, multi-node coordination, monitoring alerts and independent security review are still required before handling important customer data.

## Development and phone administration

The repository can be edited from GitHub on a phone. The node itself must run on a persistent computer with Docker. The CAT CPN dashboard is the control plane; the machine running this Compose stack is the first CAT CPN compute node.
