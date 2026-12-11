# Offline Ledger — Phase 6: Cloud Sync & External DB

> Adds an optional cloud layer on top of the local SQLite database.
> SQLite remains the source of truth on-device — sync runs in the background.
> The app works fully offline; cloud is additive, not a dependency.

---

## Stack (recommendation)

**Supabase** — PostgreSQL, real-time, built-in auth, row-level security,
open source, self-hostable. Best fit for this schema.
Alternatives: Firebase Firestore, MongoDB Atlas, PocketBase (self-host).

---

## What Phase 6 Adds

- **Auth** — email/magic link or Google OAuth via Supabase Auth.
- **Sync** — local SQLite → Supabase on foreground; pull changes on open.
- **Multi-device** — same account on Android + iOS, data stays in sync.
- **Conflict resolution** — last-write-wins via `updated_at` timestamps
  (already on all Phase 1 tables).
- **Selective sync** — profiles, categories, tags, transactions, merchant
  routes all sync. Raw messages (`raw_messages`) stay local-only.

---

## Key Decisions (expand later)

1. **Sync scope:** full sync vs. date-windowed (e.g. last 12 months only)?
2. **Conflict strategy:** `updated_at` last-write-wins is simple but lossy —
   worth revisiting for categories/routes where both devices may add rows.
3. **Self-host option:** Supabase is self-hostable — relevant if privacy is
   a concern for financial data going to a third-party server.
4. **Row-level security:** each user's data isolated at the DB level, not
   just the app level.
5. **Encryption:** encrypt sensitive fields (amount, merchant, note) before
   upload? Adds complexity but stronger privacy guarantee.

---

## Out of Scope (for now)

- ❌ Shared ledgers / multi-user access
- ❌ Bank API / account aggregator integration
- ❌ Web dashboard
