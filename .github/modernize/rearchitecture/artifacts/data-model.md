# Existing Data Model

## MongoDB models

### Organization (`Organization`)

- Fields: `name` (required, trimmed, max 120), `organizationId` (required, unique, indexed), `createdAt`.
- Timestamps configure `createdAt`; `updatedAt` is disabled.
- `organizationId` is generated as a UUID during registration.

### User (`User`)

- Fields: `name` (required, trimmed, max 120), `email` (required, unique, lowercase, trimmed, indexed), `password` (required, excluded from default selection), `organizationId` (required, indexed), `role` (`owner | admin | member`, default `owner`).
- Mongoose timestamps provide `createdAt` and `updatedAt`.
- Passwords are bcrypt-hashed before persistence.

## Relationships and transaction behavior

- `User.organizationId` corresponds to `Organization.organizationId` by value; no Mongoose `ref`, foreign-key constraint, or multi-document transaction is present.
- Registration creates the organization, then the owner user. If a later step fails, it attempts to delete the new organization; cleanup errors are swallowed.
- No Subscription, BillingTransaction, Invoice, Resource, UsageRecord, AuditLog, or Notification model exists in the inspected source.
