# Architecture Implementation Guide

This index is not the full contract. Do not implement from this file alone; follow the artifact paths below.

## Global artifacts

- `unit_graph.yaml` — all implementation workers; entrypoints, dependencies, and source anchors. Filter to the assigned unit.
- `migration_boundary.yaml` — all workers; preserve existing behavior and use `must_rewrite` as the current-file change boundary.
- `wire_contracts.yaml` — API workers; filter by `unit` and preserve existing route/response contracts unless explicitly changed.
- `shared_modules.yaml` — workers touching shared code; filter `used_by_units` by assigned unit and use only listed `fields`.
- `cross_unit_state.yaml` — auth/API workers; filter flows where `writer.unit` or `reader.unit` matches the unit.
- `project-structure.md`, `tech-stack.md`, `data-model.md` — project-wide background only; these record existing state, not target design.

## Implementation Guide

### Unit: health-endpoint

- External trigger: `GET /api/health`.
- Read: `units/health-endpoint/behavior.yaml`, `units/health-endpoint/bindings.yaml`, `units/health-endpoint/unit_decomposition.yaml`.
- Relevant global rows: `wire_contracts.yaml` where `unit: health-endpoint`.
- Before DONE: report artifacts read, preserved response shape, unresolved contracts, and verification evidence.

### Unit: auth-api

- External trigger: register/login/logout/current-user HTTP routes.
- Read: `units/auth-api/behavior.yaml`, `units/auth-api/bindings.yaml`, `units/auth-api/unit_decomposition.yaml`.
- Filter global rows: `wire_contracts.yaml` by `unit: auth-api`; `shared_modules.yaml` by `used_by_units`; `cross_unit_state.yaml` by `writer.unit`/`reader.unit`.
- Before DONE: report preserved auth behavior, authorization and membership enforcement, unresolved/deferred contracts, and API/security test evidence.

### Unit: dashboard-api

- External trigger: `GET /api/dashboard`.
- Read: `units/dashboard-api/behavior.yaml`, `units/dashboard-api/bindings.yaml`, `units/dashboard-api/unit_decomposition.yaml`.
- Filter global rows: `wire_contracts.yaml` by `unit: dashboard-api`; `shared_modules.yaml` by `used_by_units`; `cross_unit_state.yaml` by `writer.unit`/`reader.unit`.
- Before DONE: report preserved endpoint behavior, tenant-scoping evidence, unresolved contracts, and API/security test evidence.

### Unit: application-router

- External trigger: browser app mount and route dispatch.
- Read: `units/application-router/behavior.yaml`, `units/application-router/bindings.yaml`, `units/application-router/unit_decomposition.yaml`.
- Filter `shared_modules.yaml` by `used_by_units`; this unit consumes the auth context.
- Before DONE: report old/new route compatibility, role redirect behavior, unresolved routes, and route-guard test evidence.

### Unit: auth-pages

- External trigger: `/login` and `/register`.
- Read: `units/auth-pages/behavior.yaml`, `units/auth-pages/bindings.yaml`, `units/auth-pages/unit_decomposition.yaml`.
- Filter `shared_modules.yaml` by `used_by_units`; use auth-context, API-client, and brand-component rows.
- Before DONE: report preserved form behavior, loading/error states, unresolved UX behavior, and auth-flow test evidence.

### Unit: dashboard-page

- External trigger: authenticated `/` overview and `/billing` preview.
- Read: `units/dashboard-page/behavior.yaml`, `units/dashboard-page/bindings.yaml`, `units/dashboard-page/unit_decomposition.yaml`.
- Filter `wire_contracts.yaml` by `unit: dashboard-api`; filter `shared_modules.yaml` by `used_by_units`.
- Before DONE: report preserved overview/billing behavior, data-source changes, unresolved page states, and UI/API verification evidence.
