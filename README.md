# LedgerGuard

LedgerGuard is a dynamic, multi-tenant billing and usage analytics application. It provides organization-scoped usage summaries, resource analytics, billing insights, and a transaction ledger. Each organization’s usage and billing records are stored in a tenant-specific MongoDB database.

## Features

- Organization registration and login with JWT sessions in HttpOnly cookies.
- Tenant-scoped usage analytics, resource details, comparisons, and billing insights.
- Date-range and resource-type filters, interactive usage and spending charts, and responsive dashboard layouts.
- Filtered CSV export of resource analytics (up to 10,000 rows per export).
- Paginated billing ledger with date/status filters and transaction details.
- Tenant-scoped resource catalog with create, edit, status, search, filter, and delete workflows.
- Idempotent billing transaction creation backed by Redis locks and MongoDB transactions.
- Explicit loading, empty, and error states for dashboard and ledger views.

Utilization is shown as unavailable until capacity telemetry is integrated. Dashboard usage costs come from usage records; spending trends and spending comparisons use successful billing transactions. Those transaction amounts cannot be filtered by resource type because transactions do not currently store a resource association.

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

The shared MongoDB database stores organizations and users. Authenticated requests select a separate tenant database using the organization ID from the verified session; clients cannot choose the tenant database. Redis is required when the backend starts and is used to coordinate billing idempotency locks.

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

Open the local Vite URL printed in the frontend terminal. Registering creates an organization and its owner account. The application does not automatically add sample usage or billing records. The optional `npm run seed:india-demo` command is for local demonstration only; it refuses production mode and non-local MongoDB.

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

Analytics and billing endpoints use the organization in the verified session for data scoping. Date filters are inclusive calendar dates in `YYYY-MM-DD` form. Invalid query values return a client error; protected endpoints return an authentication error when no valid session is provided.

Usage creation/listing currently exists in the backend analytics service but is not exposed as a usage-record HTTP API. Billing transactions remain pending until a payment-processing integration updates their status; creating a transaction does not charge a payment method.

The managed resource catalog is separate from historical usage records. Removing or editing a catalog resource does not change usage or billing history. Authenticated catalog routes are `GET` and `POST /api/resources`, `PATCH /api/resources/:resourceId`, and `DELETE /api/resources/:resourceId`; all records are scoped to the organization in the verified session.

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
