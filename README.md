# CAT CPN CLOUD

A phone-friendly cloud infrastructure project combining an API server, database services, and cloud object storage.

## First milestone
- Express API server with security middleware and health checks.
- MongoDB connection through Mongoose.
- A lightweight status dashboard.
- A provider-neutral storage integration planned for the next milestone.

## Requirements
- Node.js 20 or newer
- MongoDB connection string (Atlas is suitable for development)

## Run locally
1. Copy `.env.example` to `.env`.
2. Set `MONGODB_URI` to your MongoDB connection string.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open `http://localhost:3000`.

Never commit `.env` or paste database passwords into public issues or chat.

## API
- `GET /api/health` — server, database and storage-configuration status.
- `GET /api/info` — service identity and enabled capabilities.

The initial storage status only reports configuration; actual file upload/download endpoints will be added after secure authentication and object-storage credentials are configured.
