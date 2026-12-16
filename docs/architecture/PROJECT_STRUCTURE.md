# Project Structure

```text
apps/
  web/                 # React 19 + Vite + Tailwind CSS frontend
    src/
      app/             # App router and top-level pages
      components/      # Shared UI, layout, and feedback components
      features/        # Domain-organized feature modules
      hooks/           # Reusable React hooks
      lib/             # Typed API client and utilities
      services/        # API service wrappers
      stores/          # Client state stores
      styles/          # Tailwind CSS theme and global styles
      types/           # Frontend-local TypeScript types
  api/                 # NestJS + Fastify backend API
    prisma/            # Prisma schema, migrations, and seed script
    src/
      common/          # Guards, filters, interceptors, decorators, logger
      config/          # Environment loader
      database/        # PrismaService & DatabaseModule
      redis/           # RedisService & RedisModule
      modules/         # Domain modules (health, auth, tenants, shipments, etc.)
  worker/              # BullMQ background worker service
    src/

packages/
  shared-types/        # Shared TypeScript interfaces and types
  validation/          # Shared Zod schemas
  config/              # Environment schema validation & constants
  ui/                  # Shared React UI components

infrastructure/
  docker/              # Docker Compose & service Dockerfiles
  database/            # Postgres initialization SQL
  deployment/          # Deployment manifests (future phases)

docs/
  architecture/        # System & repository architecture docs
  api/                 # API response & error conventions
  database/            # Schema & indexing documentation
  development/         # Local setup & environment variable docs
```
