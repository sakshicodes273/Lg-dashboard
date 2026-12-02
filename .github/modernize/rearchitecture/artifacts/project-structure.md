# Project Structure

## Classification

Full-stack web application with separate `frontend/` and `backend/` packages; not a monorepo workspace configuration.

## Functional areas

- Authentication: registration, login, logout, current-user lookup.
- Organization bootstrap: registration creates one organization and its owner.
- Workspace dashboard: overview and billing-preview views with sample usage/spend metrics.
- API platform: health check, authentication routes, one dashboard route.

No organization administration, team management, payment, invoice, subscription, resource persistence, notification, or audit domain is implemented in the inspected source.

## Layers and source counts

Counts are source files under `backend/src/` and `frontend/src/`; dependency and build-output directories are excluded.

| Package/layer | Files | Contents |
|---|---:|---|
| Backend application root | 2 | Express app composition and server entry |
| Backend config | 1 | MongoDB connection |
| Backend controllers | 1 | Authentication handlers |
| Backend middleware | 1 | JWT-cookie authentication |
| Backend models | 2 | Organization and User |
| Backend routes | 2 | Auth and dashboard routers |
| Frontend root | 4 | React entry, router, and CSS |
| Frontend components | 1 | Brand |
| Frontend context | 1 | Authentication state |
| Frontend layouts | 1 | Dashboard shell/sidebar |
| Frontend pages | 3 | Login, registration, dashboard |
| Frontend services | 1 | Fetch-based API client |
| Frontend types | 1 | User and dashboard metrics |
| Frontend assets | 3 | Images/SVGs |

## Entry points and routing

- Backend startup: `backend/src/server.ts`; it validates `JWT_SECRET`, connects MongoDB, and starts Express.
- Express app: `backend/src/app.ts`; health route is `GET /api/health`, with auth and dashboard routers mounted under `/api/auth` and `/api/dashboard`.
- Frontend startup: `frontend/src/main.tsx`; mounts `App` and imports global CSS.
- Browser routes in `frontend/src/App.tsx`: `/login`, `/register`, `/`, `/billing`, plus a fallback redirect. `/` and `/billing` use the same dashboard component.

## Configuration

- `backend/.env.example`: port, frontend origin, MongoDB URI, JWT secret, and environment.
- `frontend/.env.example`: API base URL.
- `backend/tsconfig.json` and `frontend/tsconfig.json`: strict TypeScript configurations.
- `frontend/vite.config.js`: React and Tailwind Vite plugins.
