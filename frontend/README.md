# LedgerGuard frontend

The React and TypeScript application uses role-specific organization and Super Admin panels. Navigation and client-side route access are defined in `src/navigation.ts`; the backend remains the authorization boundary and reloads the user's role and organization from the authenticated account.

Organization roles receive different navigation:

- `ORG_ADMIN` can manage organization settings, members, billing, resources, and workspace administration.
- `BILLING_MANAGER` can access permitted billing and reporting modules, with read access to resource inventory.
- `DEVELOPER` is routed to resource management and does not receive billing or cost analytics access.
- `VIEWER` receives read-only organization pages.
- `SUPER_ADMIN` is routed to the separately protected platform panel.

Existing organization, billing ledger, resource catalog, team, settings, notification, and support pages remain connected to their current APIs. Sidebar destinations that do not yet have a service show an explicit not-configured state; they do not display fabricated financial or operational data.

## Local development

From this directory, install dependencies with `npm install`, start the frontend with `npm run dev`, run checks with `npm run build`, and run tests with `npm test`. Configure `VITE_API_URL` when the backend is not available at the default local address.
