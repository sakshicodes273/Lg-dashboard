# LedgerGuard

LedgerGuard is a dynamic, multi-tenant billing and usage analytics application. It provides organization-scoped usage summaries, resource analytics, billing insights, and a transaction ledger. Each organization’s usage and billing records are stored in a tenant-specific MongoDB database.



## Features

- Organization registration and login with JWT sessions in HttpOnly cookies.
- Separate `/super-admin/*` and `/organization/*` protected application panels with role-based login redirects.
- Super Admin organization dashboard with database-backed counts, 12-month registration growth, status distribution, and recent registrations.
- Searchable, filterable, date-sortable organization registry with member/admin summaries, paginated organization details, tenant usage/billing summaries, and activation/suspension.
- Database-backed platform and organization notifications with per-user read state.
- Organization settings with role-limited profile edits, optional India business details, and a searchable Help Center.
- Tenant-scoped member directory, Organization-Admin-only membership controls, and hashed single-use invitation links that expire after seven days.
- Tenant-scoped usage analytics, resource details, comparisons, and billing insights.
- Date-range and resource-type filters, interactive usage and spending charts, and responsive dashboard layouts.
- Filtered CSV export of resource analytics (up to 10,000 rows per export).
- Paginated billing ledger with date/status filters and transaction details.
- Tenant-scoped resource catalog with create, edit, status, search, filter, and delete workflows.
- Database-backed role permissions with a Super Admin matrix, bounded grant updates, tenant-aware API checks, and permission-change audit history.
- Read-only administrative and security audit logs with tenant-scoped Organization Admin access, filtering, real database summaries, and activity details.
- Idempotent billing transaction creation backed by Redis locks and MongoDB transactions.
- Explicit loading, empty, and error states for dashboard and ledger views.

Utilization is shown as unavailable until capacity telemetry is integrated. Dashboard usage costs come from usage records; spending trends and spending comparisons use successful billing transactions. Those transaction amounts cannot be filtered by resource type because transactions do not currently store a resource association. Platform subscription billing, invoices, payment-provider events, and revenue reporting are not implemented; the Super Admin panel does not invent or estimate those records. Organization onboarding does not have a pending approval state. Platform activity therefore reports persisted organization and member registrations only; role and permission changes are recorded separately in `AdminAction`.

## Technology stack

- Frontend: React, TypeScript, Vite, React Router, Recharts, and Lucide.
- Backend: Node.js, TypeScript, Express, and Mongoose.
- Data/services: MongoDB and Redis.
- Validation: Vitest for frontend/backend tests; Oxlint for frontend linting.

## Prerequisites

- Node.js 20.19+ or 22.12+.
- MongoDB running as a replica set (or a supported sharded cluster). Standalone MongoDB does not support the billing transaction workflow.
- Redis running and reachable by the backend.

## Configuration

Copy the example files and provide local configuration:

```sh
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Set these backend variables in `backend/.env`:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Runtime environment; use `development` locally. |
| `PORT` | Backend HTTP port (defaults to `4000`). |
| `FRONTEND_ORIGIN` | Allowed frontend origin, such as your local Vite origin. |
| `MONGODB_URI` | MongoDB replica-set or supported sharded-cluster connection URI. |
| `REDIS_URL` | Redis connection URL. |
| `JWT_SECRET` | Private signing secret of at least 32 characters. Generate a unique value; do not commit it or share it. |

Set `VITE_API_URL` in `frontend/.env` when the API is not at the development default `http://localhost:4000/api`. The frontend example file documents that default.

The shared MongoDB database stores organizations and users. Authenticated requests load the current user role and organization membership from the shared database before selecting a separate tenant database; the client and JWT cannot choose the tenant database. Redis is required when the backend starts and is used to coordinate billing idempotency locks.

For a local replica set, start MongoDB with replica-set support and initialize it once:

```sh
mongod --replSet rs0 --bind_ip localhost --dbpath <data-directory>
mongosh --eval "rs.initiate()"
```

The example MongoDB URI is configured for a local `rs0` replica set. Use your provider’s replica-set or sharded-cluster URI for hosted MongoDB.

## Run locally

Install dependencies and start the backend in one terminal:

```sh
cd backend
npm ci
npm run dev
```

Start the frontend in a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open the local Vite URL printed in the frontend terminal. Registering creates an organization and its owner account. The application does not automatically add sample usage or billing records. The optional `npm run seed:workspace-demo` command adds clearly marked demo-only members and an invitation to local MongoDB; it does not create billing or usage records. The separate `npm run seed:india-demo` command creates labeled demo usage and billing records and is also restricted to local MongoDB.

To grant platform access, first create a regular user account and then promote it using the documented `bootstrap:super-admin` command in [backend/README.md](./backend/README.md). Sign-in and route redirects select the platform or organization panel from the current server-authenticated role.

## API overview

All API paths are prefixed with `/api`. Protected routes require the LedgerGuard session cookie.

| Area | Routes |
| --- | --- |
| Health | `GET /health`, `GET /health/redis` |
| Authentication | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Dashboard | `GET /dashboard` — accepts `startDate`, `endDate` (`YYYY-MM-DD`) and `resourceType`. |
| Analytics | `GET /analytics/resource-details` — filters, sorting, and pagination; add `format=csv` to download all matching rows (maximum 10,000). |
| Analytics | `GET /analytics/usage-comparison`, `GET /analytics/spending-comparison`, `GET /analytics/billing-insights` |
| Resources | `GET /resources`, `POST /resources`, `PATCH /resources/:resourceId`, `DELETE /resources/:resourceId` — tenant-scoped catalog management. |
| Billing | `GET /billing/transactions` — date/status filters and pagination. |
| Billing | `GET /billing/transactions/:transactionId`, `POST /billing/transactions` |
| Super Admin | `GET /super-admin/overview` — organization/user counts, monthly registration growth, status counts, and recent registrations. Pending onboarding is reported as untracked; platform revenue is omitted because no platform revenue ledger exists. |
| Super Admin | `GET /super-admin/organizations` — search by organization name/ID, filter by active/suspended status, sort by registration date (`sort=asc|desc`), and paginate (`page`, `limit`). Includes admin email and member count. |
| Super Admin | `GET /super-admin/organizations/:organizationId` — organization profile, administrator, paginated users (`usersPage`, `usersLimit`), tenant resource/usage details, recorded billing summary, and registration activity. |
| Super Admin | `POST /super-admin/organizations`, `PATCH /super-admin/organizations/:organizationId` — create, rename, suspend, or activate organizations. |
| Super Admin user management | `GET /super-admin/users/statistics`, `GET /super-admin/users` — database-backed user and pending-invitation statistics, search, organization/role/status filters, sorting, and pagination. |
| Super Admin user management | `GET /super-admin/users/:userId`, `PATCH /super-admin/users/:userId/role`, `PATCH /super-admin/users/:userId/status` — safe user profile and organization details, role assignment, and account activation/deactivation. Self changes are rejected and account/role actions are recorded. |
| Super Admin roles | `GET /super-admin/roles`, `PATCH /super-admin/roles/:role` — database-backed role counts and permission matrix; changes are limited to each role's built-in capabilities and audited. |
| Notifications | `GET /notifications`, `PATCH /notifications/:notificationId/read` — list scoped notifications and mark one as read. |
| Notifications | `POST /notifications` — create a platform notice as Super Admin or an organization notice as Organization Admin. |
| Organization settings | `GET /organization/settings`, `PATCH /organization/settings` — view the authenticated organization profile; only Organization Admins can update its name and optional India business/contact details. |
| Workspace team | `GET /organization/team` — searchable/paginated members for the authenticated organization; `PATCH` and `DELETE /organization/team/:userId` plus `PATCH /organization/team/:userId/status` are Organization-Admin-only and tenant-scoped. |
| Workspace invitations | `GET`/`POST /organization/team/invitations`, `DELETE /organization/team/invitations/:invitationId` — manage organization-scoped invitations. `POST /organization/team/invitations/accept` accepts a one-time token without requiring a session. |
| Audit logs | `GET /audit-logs` — Super Admin platform view or Organization Admin tenant-scoped view; supports search, action/module/status/date filters, pagination, and activity summary counts. |

Analytics and billing endpoints derive the organization from the authenticated user's current database membership. Date filters are inclusive calendar dates in `YYYY-MM-DD` form. Invalid query values return a client error; protected endpoints return an authentication error when no valid session is provided.

Super Admin endpoints require a current `SUPER_ADMIN` role loaded from the shared user database. Organization users cannot access platform endpoints. Organization lifecycle creation and access controls are available; organization member management is scoped to the current membership and invitations are not sent by email. User passwords and session tokens are excluded from user-management responses. Account status defaults to active for new accounts, and deactivated accounts cannot sign in or continue making authenticated requests. Last-login data is not currently recorded.

Usage creation/listing currently exists in the backend analytics service but is not exposed as a usage-record HTTP API. Billing transactions remain pending until a payment-processing integration updates their status; creating a transaction does not charge a payment method.

The managed resource catalog is separate from historical usage records. Removing or editing a catalog resource does not change usage or billing history. Authenticated catalog routes are `GET` and `POST /api/resources`, `PATCH /api/resources/:resourceId`, and `DELETE /api/resources/:resourceId`; all records are scoped to the organization in the authenticated user's current database membership.

## Testing and builds

Run backend tests and TypeScript build:

```sh
cd backend
npm test
npm run build
```

Run frontend tests, production build, and lint:

```sh
cd frontend
npm test
npm run build
npm run lint
```

The backend tests use mocks for tenant/database behavior and do not require production data. Running the application itself requires the configured MongoDB and Redis services.

## Day 38 final verification

Actual local verification completed for the final submission:

- Backend tests: 16 test files passed, 99 tests passed.
- Frontend tests: 18 test files passed, 58 tests passed.
- Backend TypeScript build passed.
- Frontend TypeScript and Vite production build passed.
- Frontend lint completed with 5 warnings and no lint errors.
- Backend health endpoint responded successfully.
- Redis health endpoint responded successfully.
- MongoDB and Redis connections started successfully.
- Frontend production preview responded with HTTP 200.
- Invalid credentials returned `401 Email or password is incorrect`.
- Invalid JWT/session cookies returned `401 Session is invalid or expired`.
- Protected unauthenticated platform access returned `401 Authentication required`.

The repository has no tracked `.env` file and the example environment files contain placeholders only. MongoDB and Redis are required for a live backend; the unit suites use mocks and do not modify production records.
