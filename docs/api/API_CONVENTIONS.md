# API Conventions

## Base Path & Versioning

- All API endpoints are prefixed with `/api/v1`.
- OpenAPI / Swagger documentation is served at `/api/docs`.

## Correlation IDs

- Every request accepts `x-correlation-id`. If omitted, the API generates a UUIDv4.
- The correlation ID is echoed in the `x-correlation-id` response header and included in JSON response bodies.

## Success Response Envelope

```json
{
  "success": true,
  "data": {},
  "correlationId": "uuid",
  "timestamp": "2026-12-10T00:00:00.000Z"
}
```

## Error Response Envelope

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": []
  },
  "correlationId": "uuid",
  "timestamp": "2026-12-10T00:00:00.000Z",
  "path": "/api/v1/..."
}
```

## Health Endpoints

- `GET /api/v1/health` — Liveness & dependency status (`database`, `redis`).
- `GET /api/v1/health/ready` — Readiness probe returning `503` if PostgreSQL or Redis is down.
