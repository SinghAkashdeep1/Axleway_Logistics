# Environment Variables

All backend and worker environment variables are validated at startup via `@logistics/config` (`validateEnv`).

| Variable                 | Required | Default                 | Description                                                         |
| ------------------------ | -------- | ----------------------- | ------------------------------------------------------------------- |
| `NODE_ENV`               | No       | `development`           | Runtime environment (`development`, `test`, `production`)           |
| `LOG_LEVEL`              | No       | `info`                  | Pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`) |
| `API_HOST`               | No       | `0.0.0.0`               | Fastify bind host                                                   |
| `API_PORT`               | No       | `4000`                  | Fastify HTTP port                                                   |
| `API_PREFIX`             | No       | `api/v1`                | Global API route prefix                                             |
| `CORS_ORIGINS`           | No       | `http://localhost:5173` | Comma-separated allowed CORS origins                                |
| `DATABASE_URL`           | Yes      | —                       | PostgreSQL connection string                                        |
| `REDIS_URL`              | Yes      | —                       | Redis connection URL                                                |
| `JWT_ACCESS_SECRET`      | Yes      | —                       | Signing secret for access tokens (min 16 chars)                     |
| `JWT_REFRESH_SECRET`     | Yes      | —                       | Signing secret for refresh tokens (min 16 chars)                    |
| `JWT_ACCESS_EXPIRES_IN`  | No       | `15m`                   | Access token TTL                                                    |
| `JWT_REFRESH_EXPIRES_IN` | No       | `7d`                    | Refresh token TTL                                                   |
| `WORKER_CONCURRENCY`     | No       | `5`                     | BullMQ worker concurrency                                           |
| `VITE_API_BASE_URL`      | No       | `/api/v1`               | Frontend API base URL                                               |
