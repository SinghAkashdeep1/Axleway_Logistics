# Database Schema (Phase 0)

## Engine & ORM

- **Database**: PostgreSQL
- **ORM**: Prisma (`apps/api/prisma/schema.prisma`)

## Core Tables

| Table                   | Purpose                                                          | Tenant Scoped                           |
| ----------------------- | ---------------------------------------------------------------- | --------------------------------------- |
| `tenants`               | Top-level courier, broker, or forwarder organizations            | Root entity                             |
| `companies`             | Legal company entities under a tenant (Philippine address/TIN)   | `tenant_id`                             |
| `users`                 | Platform and tenant user accounts                                | `tenant_id`                             |
| `roles`                 | System or tenant-custom RBAC roles                               | `tenant_id` (nullable for system roles) |
| `permissions`           | Granular `resource:action` permission definitions                | Global catalog                          |
| `role_permissions`      | Join table linking roles to permissions                          | Via `role_id`                           |
| `user_role_assignments` | Assigns roles to users, optionally scoped to a `branch_id`       | `tenant_id`                             |
| `branches`              | Operational branches under a company                             | `tenant_id`                             |
| `hubs`                  | Sorting centers, gateways, port facilities, and last-mile depots | `tenant_id`                             |
| `audit_logs`            | Immutable action trail with correlation ID and metadata          | `tenant_id`                             |

## Indexing Strategy

- Composite indexes lead with `tenant_id` (e.g., `(tenant_id, status)`, `(tenant_id, created_at DESC)`, `(tenant_id, hub_type, is_active)`).
- Unique constraints enforce tenant-scoped uniqueness (e.g., `(tenant_id, email)` on `users`, `(tenant_id, code)` on `branches` and `hubs`).
