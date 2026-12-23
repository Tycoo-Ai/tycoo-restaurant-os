# Tycoo Dining — Pilot-Readiness Checklist (Before First Paying Restaurant)

Final pre-pilot checklist generated with Claude after locking permanent shop-bound QR codes and completing the multi-restaurant SaaS portal (`/tycoo`).

1. **PostgreSQL cutover & RLS proof**: Run Prisma migrations and `prisma/migrations/0001_init_rls/migration.sql` against a managed PostgreSQL instance with the non-superuser `tycoo_app` role (`NOBYPASSRLS`, non-owner). Confirm every query path fails closed when tenant context is missing.
2. **Backups & restore drill**: Enable point-in-time recovery (PITR), define RPO/RTO, and perform a real restore drill into a scratch database before go-live.
3. **UPI & payment webhook verification**: Verify provider signatures, enforce idempotency on provider event IDs, and handle late, duplicate, and out-of-order callbacks. Keep pay-at-counter as fallback.
4. **Permanent QR lost-sticker edge case**: By default, QR regeneration is blocked (`409`) so active stickers are never accidentally changed or merged across shops. Before pilot scale, confirm whether to add a separate owner-approved, audit-logged *"retire damaged sticker & issue replacement"* workflow bound to the same shop.
5. **Shop Admin account lifecycle**: Support password reset, staff offboarding/deactivation, forced session invalidation on role change, and data retention/export on restaurant churn.
6. **Shop logo & upload safety**: Validate MIME type and file magic bytes, strip metadata, enforce size limits, and serve uploaded logos/photos from object storage with tenant-scoped paths.
7. **Monitoring & alerting**: Add error tracking, uptime checks on `/api/v1/health`, menu, and order routes, and alerts on cross-tenant / RLS-denied query attempts.
8. **Lunch-rush load test**: Simulate concurrent table scans, group joins, and order placements over weak mobile data / budget Android viewports.
9. **Legal sign-off (GST / FSSAI / DPDP)**: Get a CA to confirm GST invoice fields, FSSAI display rules, and DPDP Act 2023 consent/deletion flows. Publish Privacy Notice and Terms.
10. **Operational runbook & support**: Document escalation owner and response steps for failed payments, stuck kitchen orders, and damaged QR stickers.
