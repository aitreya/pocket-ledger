# First-Run Onboarding — Cross-Phase Feature

> The very first launch: get a brand-new user from install to their first
> transaction with as little friction as possible. This is a **personal tool**,
> not a SaaS signup — onboarding should be *short, skippable, and honest*, never
> a multi-screen marketing funnel.
>
> Inherits all tokens/components from `phase1/ui.md`. Primarily a Phase 1 surface;
> later phases layer their own first-time moments on top (see §6).
>
> **Don't confuse this with Phase 4 permission onboarding.** That flow
> (`phase4/ui.md §4.1`) is about granting SMS/notification access. *This* is the
> cold-start welcome + workspace setup that runs once on first install.

---

## 0. Principles

1. **Time-to-first-transaction is the metric.** Every screen between launch and a
   logged transaction must earn its place. Default everything; ask almost nothing.
2. **Skippable end-to-end.** A "Skip" path lands on a working app with sensible
   defaults (the seed already creates a profile + categories). Onboarding only
   *personalizes*; it is never *required*.
3. **Honest, not salesy.** One line of value prop ("Offline. Private. Yours."),
   then get out of the way.
4. **Idempotent + re-runnable.** Gated on a single durable flag; re-runnable from
   Settings for testing or a fresh start.

---

## 1. Trigger & Gating

- Runs when the **onboarding flag is unset** (fresh install or post-wipe).
- **Storage decision (recommended):** add a tiny key-value table to the Phase 1
  schema rather than scattering flags in AsyncStorage —

  ```sql
  CREATE TABLE app_meta (
    key   TEXT PRIMARY KEY,
    value TEXT
  );
  -- e.g. ('onboarded','1'), ('schema_intro_seen','1'), later ('lastReadAt:sms', …)
  ```

  This gives every durable app flag one home, it's included in backups (see
  `backup-restore.md`), and it syncs cleanly in Phase 6. AsyncStorage stays for
  truly ephemeral UI state only.
  > Note: `features/ingestion-architecture.md` mentions a `lastReadAt` bookmark in
  > AsyncStorage — fold that into `app_meta` for consistency when Phase 2 lands.
- The flow is presented as a **full-screen stack above the tabs**, dismissed on
  completion or skip, which flips `app_meta.onboarded = '1'`.

---

## 2. The Flow (3 screens, all skippable)

Keep it to three light steps. Seeding already happened at DB init (`spec.md
§2.5`), so onboarding *confirms and personalizes* rather than *creates from
scratch*.

```
①  Welcome   →   ②  Categories   →   ③  Ready
   (value prop)    (confirm/trim)      (go log one)
   [ Skip → lands on Dashboard empty state at any point ]
```

### 2.1 ① Welcome

```
┌─────────────────────────────────────────┐
│                                          │
│                 🧾                        │
│            Offline Ledger                 │
│                                          │
│      Track every rupee. Offline.          │
│        Private. Yours.                     │
│                                          │
│   • Works fully offline — no account      │
│   • Your data never leaves the device     │
│   • Export to a sheet any time            │
│                                          │
│            [ Get started ]                │
│            Skip setup                     │
└─────────────────────────────────────────┘
```

- No login, no email, no permissions here. Sets the offline-first expectation.
- "Skip setup" → straight to Dashboard empty state (defaults already seeded).

### 2.2 ② Your categories

The seed set is already in the DB. This screen just lets the user **trim or add**
so the category picker feels like theirs from transaction #1.

```
┌─────────────────────────────────────────┐
│  ‹  Your categories                       │
│  We've added a starter set. Keep what     │
│  fits, remove what doesn't — edit any     │
│  time in Settings.                        │
│                                          │
│  ● Food         ✓     ● Health      ✓     │  ← tap chip to toggle on/off
│  ● Transport    ✓     ● Entertainment ✓   │
│  ● Groceries    ✓     ● Income      ✓     │
│  ● Bills        ✓     ● Misc        ✓     │
│  ● Shopping     ✓                         │
│  + Add your own                           │  ← inline create (name + color)
│                                          │
│            [ Continue ]                   │
└─────────────────────────────────────────┘
```

- Deselecting a **seeded** category before any transaction uses it = hard delete
  (clean). After data exists they'd follow the normal "becomes Uncategorized"
  rule — but at onboarding there's no data yet, so deletion is safe.
- "Profile" is intentionally **not** a step — the seed's default `Personal`
  profile is enough. A power user can rename/add profiles in Settings. (Avoids a
  screen 95% of users would skip.)

### 2.3 ③ Ready

```
┌─────────────────────────────────────────┐
│                 ✅                        │
│            You're all set                 │
│                                          │
│   Tap + any time to log a transaction.    │
│   Everything stays on this device.        │
│                                          │
│        [ Log my first one ]               │  ← opens Add modal directly
│        Go to dashboard                    │
└─────────────────────────────────────────┘
```

- Primary CTA opens the **Add Transaction modal** (keypad up) — the fastest path
  to the aha moment. Secondary lands on the Dashboard empty state.

---

## 3. Dashboard Empty State (post-onboarding hand-off)

Already specified in `phase1/ui.md §5.1` (the "No transactions yet" + Add CTA).
Onboarding simply ensures the user arrives here (or in the Add modal) with
categories ready. No new component needed — reuse `EmptyState`.

---

## 4. New Components

| Component | Notes |
| :--- | :--- |
| `OnboardingStack` | the 3-screen full-screen flow + skip handling |
| `OnboardingSlide` | shared layout: art, title, body, primary/secondary CTA |
| `CategorySeedGrid` | toggle-able starter-category chips + inline add |

Everything else (chips, buttons, Add modal, EmptyState) is reused from Phase 1.

---

## 5. States & Edge Cases

| Case | Behaviour |
| :--- | :--- |
| Skip at any step | flip `onboarded=1`, land on Dashboard empty state |
| Kill app mid-flow | flag still unset → onboarding restarts next launch |
| All categories deselected | allow it, but warn once ("you can add categories later") |
| Re-run from Settings | "Settings → About → Replay intro" resets `onboarded`, keeps data |
| Post-wipe ("Wipe all data") | re-seeds + clears flag → onboarding shows again |
| Restore from backup | onboarding is skipped if the restored DB has `onboarded=1` |

---

## 6. How Later Phases Layer On (not built here)

Onboarding is **layered**, not monolithic — each capability introduces its own
*first-time* moment, gated by its own flag, only when the user opts in:

| Phase | First-time moment | Where it's specced |
| :--- | :--- | :--- |
| **1** | Welcome + categories (this doc) | here |
| **2** | First automation enable → "review everything" safety nudge | `phase2/ui.md §6` |
| **4** | Staged permission onboarding (SMS/notif/battery/Shortcuts) | `phase4/ui.md §4.1` |
| **5** | First LLM enable → local-first + model download nudge | `phase5/ui.md §5.6` |
| **6** | First sign-in / sync setup | (deferred) |

Keeping them separate means a user who never enables SMS never sees a permission
screen, and the cold-start stays three light steps forever.

---

## 7. Accessibility & Polish

- [ ] Every slide reachable/operable by screen reader; "Skip" always focusable.
- [ ] Art is decorative (`accessibilityElementsHidden`) — never the only signal.
- [ ] Category toggles announce selected/unselected state in text.
- [ ] Honors reduce-motion (cross-fade slides, no parallax).
- [ ] Largest dynamic type doesn't clip CTAs; slides scroll if needed.
- [ ] Dark mode verified.

---

## 8. Build Order

1. **`app_meta` table** + a tiny `meta` DAO (`get(key)`, `set(key,value)`).
2. **`onboarded` gate** in the root layout (show stack if unset).
3. **`OnboardingStack` + `OnboardingSlide`** — welcome + ready screens first.
4. **`CategorySeedGrid`** wired to the seed/category DAO (toggle = create/delete).
5. **Hand-off** — "Log my first one" opens the Add modal; skip paths.
6. **Replay-intro** entry in Settings; verify the wipe-data path re-triggers.
7. A11y + reduce-motion pass.

---

### Decisions (recommended, proceed unless you object)
1. **Flag storage:** `app_meta` kv table in SQLite (recommended) over AsyncStorage.
2. **Profile step:** omit it — default `Personal` profile is enough; rename in
   Settings. (Recommended; add a step later only if multi-profile becomes common.)
3. **Length:** 3 screens, all skippable (recommended). Could trim to 1 (welcome
   only) if even that feels heavy for a personal tool.
