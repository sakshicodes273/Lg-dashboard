# Existing Technology Stack

## Runtime and frameworks

- TypeScript on Node.js; README prerequisite is Node.js 20.19+ or 22.12+.
- Frontend: React `^19.3.1`, React DOM `^19.3.1`, React Router `^7.18.5`, Vite `^8.3.6`, Tailwind CSS `^4.3.4`.
- Backend: Express `^5.1.0`, Mongoose `^8.12.1`, MongoDB driver transitively provided by Mongoose.
- Authentication/security dependencies: `jsonwebtoken ^9.0.2`, `bcrypt ^6.0.0`, Helmet `^8.1.0`, CORS `^2.8.5`, cookie-parser `^1.4.7`.
- Other frontend dependencies include Axios and lucide-react; the current API client uses `fetch`.
- Backend dev tooling: TypeScript `^5.8.2`, tsx `^4.19.3`; frontend build/type check uses TypeScript `^5.8.2`, Oxlint `^1.90.0`.

## Build and configuration

- Backend scripts: `dev`, `build`, `start`; strict NodeNext TypeScript output to `backend/dist`.
- Frontend scripts: `dev`, `build`, `lint`, `preview`; Vite build with TypeScript no-emit checking.
- MongoDB URI, JWT secret, port, frontend origin, and frontend API base URL are environment-configured.
- Redis is not present in the inspected package manifests, source, or environment examples.
- No test runner or test script is configured in either package.

## Existing implementation constraints

- Backend session is a JWT in an HttpOnly cookie; password hashing uses bcrypt.
- Frontend and backend communicate through credentialed HTTP requests.
- No charting or PDF-generation package is listed; displayed charts are hand-authored CSS/HTML.
- README identifies current dashboard usage and billing figures as sample data pending a billing source.
