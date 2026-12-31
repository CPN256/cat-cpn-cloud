# CAT CPN CLOUD Database

## Direction

CAT CPN CLOUD will provide a CAT CPN-managed database service. The first implementation uses MongoDB as its storage engine while CAT CPN owns the service layer, tenant model, API contract, dashboard, quotas, monitoring and customer experience. This gives us a working platform without pretending that a new storage engine has already been built.

## Initial data model

- CloudDatabase: one database workspace owned by a verified account, with a unique owner-scoped name, status and storage quota.
- CloudRecord: JSON records partitioned by database and collection, with owner-scoped indexes.
- Database service: controlled operations for creating databases, listing a user's databases and inserting records.

## Security rules before public API launch

1. Never accept ownerId from an untrusted request body. Derive it from a verified login token.
2. Add authentication and authorization middleware before exposing database operations.
3. Scope every read, update and delete by both database ID and authenticated owner ID.
4. Enforce record-size limits, database quotas and rate limits.
5. Keep database credentials in server-side environment variables only.
6. Add automated backups, restore testing, audit logs and abuse monitoring before production customer data is accepted.

## Roadmap

1. Database service and data models.
2. Account authentication and owner-scoped API routes.
3. Dashboard for creating and managing databases.
4. Secure query and record APIs with pagination.
5. Backups, usage reporting and developer keys.
6. Evaluate an independent CAT CPN storage engine only when scale and engineering capacity justify it.
