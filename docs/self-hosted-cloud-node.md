# CAT CPN CLOUD — Self-hosted cloud node

CAT CPN CLOUD runs its own API, database engine, object storage engine and host/service manager together as one deployable node. It does not require MongoDB or a third-party database/storage service.

## What this provides

- The CAT CPN API and dashboard on port 3000.
- The CAT CPN Database Server and Storage Server as managed internal services.
- Persistent local filesystem data.
- Automatic PERSIST restoration when the cloud runtime starts.
- Private database, storage and host-agent ports (3100, 3200 and 3300).

## Hardware boundary

The software belongs to CAT CPN, but it must run on a computer that remains powered and connected to the internet. Android phones can run a development/test node using a Linux userland such as Termux, but Android battery management, mobile-network NAT and device limitations mean a phone is not a dependable always-on production host. Vercel can continue to serve a separate dashboard/control plane; its serverless filesystem must not be treated as persistent database or object storage.

## Linux VPS deployment

1. Use a machine you own or are authorized to administer, with Node.js 20 or newer.
2. Clone this repository.
3. Run `node scripts/init-node-env.js` to create a private `.env` file with five independently generated secrets.
4. Keep `.env` private. Never commit it, paste it into chat or put values in browser code.
5. Start the node with `npm run start:cloud`.
6. Route port 3000 through a trusted HTTPS reverse proxy. Do not expose ports 3100, 3200 or 3300.
7. Back up the `cat-data` directory regularly.

Docker is optional and is not required by the native runtime.

## Android phone deployment

See [Android phone server guide](android-phone-server.md). The Android setup uses Termux and Node.js directly, without Docker or root access.

## Important current limitations

This is an early single-node prototype, not production-hardened cloud infrastructure. The JSONL database and storage engines use process-local coordination and are not safe for multiple nodes sharing the same data. Backups, restore drills, log compaction, durable index definitions, multi-node coordination, monitoring alerts and independent security review are still required before handling important customer data.
