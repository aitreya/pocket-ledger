# Offline Ledger — Phase 3 UI/UX Spec

> Companion to `phase3/spec.md` and `plan/features/review-popup/spec.md`.
> Phase 3 is the **learning** phase. Its UI job is twofold: (1) make the popup
> feel *almost done for you* — categories pre-filled from routes — and (2) give
> the user a place to **see, teach, and edit** the routing table.
>
> Inherits all tokens/components from `phase1/ui.md` and `phase2/ui.md`. Adds
> only what's new below.
>
> **North-star UX metric (Phase 3):** after a few weeks of use, the Review Popup
> is **swipe-right-only** — almost every card arrives correctly categorized, and
> the rare correction takes one tap *and* teaches the app for next time.

---

## 1. What's New in the UI (at a glance)

| Surface | Type | Where |
| :--- | :--- | :--- |
| **Category pre-fill** | popup card change | Review Popup (Phase 3 variant) |
| **"Remember this merchant" switch** | inline card toggle (default OFF) | Review Popup card |
| **Merchant Map** | full settings screen | Settings → Automation (replaces basic routes) |
| **Per-rule edit sheet** | bottom sheet | Merchant Map → tap a rule |
| **Rule tester** | inline tool | edit sheet / add flow |
| **Map this merchant** | bottom sheet | Ledger long-press |
| **Batch suggestion card** | card | end of review / Dashboard |
| **People section** | grouped list | Merchant Map (P2P) |
| **UPI class badge** | inline chip | cards, rows, map |

---

## 2. New Design Tokens (additive)

### 2.1 UPI-class accent colors

Used **only** on the small class badge — never on amounts or category dots.

| Class | Token | Light | Badge label |
| :--- | :--- | :--- | :--- |
| BUSINESS | `clsBusiness` | reuse `auto` (sky) | `BIZ` |
| PERSONAL | `clsPersonal` | `#7C3AED` (purple) | `P2P` |
| UTILITY | `clsUtility` | reuse `warning` (amber) | `UTIL` |
| GOVERNMENT | `clsGovt` | `#475569` (slate) | `GOVT` |
| UNKNOWN | `clsUnknown` | `textMuted` | — (no badge) |

### 2.2 New iconography

- `🧠`/`◆` learned route · `🌱` seed route · `👤` person (P2P) · `💡` suggestion
- `🧪` rule tester · `→` mapping arrow (pattern → category)

---

## 3. New Components (additive)

| Component | Notes |
| :--- | :--- |
| `UpiClassBadge` | tiny class chip (`BIZ`/`P2P`/`UTIL`/`GOVT`) |
| `MerchantMapScreen` | full screen: tabs + search + grouped lists |
| `RouteEditSheet` | per-rule editor (category, tags, pattern, type, enable, delete) |
| `RuleTester` | text input → live "would match / wouldn't match" verdict |
| `LearnMerchantToggle` | inline "Remember this merchant" switch on the card (default OFF) + scope selector revealed when on |
| `MapMerchantSheet` | Ledger long-press → create a route from an existing tx |
| `BatchSuggestionCard` | "You've seen ZEPTO 5× — map it once?" |
| `PersonRow` | P2P route row showing the assigned name |
| `AddRuleFlow` | manual pre-emptive rule creation (UPI/merchant → category) |

> `MerchantMapScreen` **replaces** the basic routes manager from
> `phase2/ui.md §5.4.2`. The Settings entry label changes from "Merchant routes"
> to **"Merchant Map"**.

---

## 4. Review Popup — Phase 3 variant

The component is unchanged (review-popup spec). The **data** is richer:

```
┌─────────────────────────────────────────┐
│  ⏳ Pending · 1 of 4        ━━░░░░░░░░   │
├─────────────────────────────────────────┤
│  −₹420                  BIZ ◎ AUTO       │  ← UpiClassBadge + source mark
│  Swiggy · Today 2:14 PM                  │
│  swiggy@icici                            │  ← UPI ID shown when present (mono, muted)
│                                          │
│  Category   ● Food ▾            ✓ route  │  ← PRE-FILLED from route (no longer empty)
│  Tags       [#Swiggy ✕] + add            │  ← pre-filled from route
│  Note       Add a note…                  │
│  Remember this merchant        [  ●] OFF │  ← opt-in, DEFAULT OFF
│  ───────────────────────────────────── │
│  VM-HDFCBK: "Rs.420 debited …"       ›  │
├─────────────────────────────────────────┤
│       [ ✎ Edit ]        [ ✓ Confirm ]    │
└─────────────────────────────────────────┘
```

Phase 3 deltas vs Phase 2:
- **Category + tags arrive pre-filled** when a route matched. A small `✓ route`
  marker on the category row signals "this came from a saved rule" (tap it →
  "from rule: contains SWIGGY" + a shortcut to edit that rule).
- **UPI ID** is surfaced (mono, muted) when present, and the **`UpiClassBadge`**
  shows BIZ/P2P/UTIL/GOVT so a P2P transfer reads differently from a merchant
  spend at a glance.
- **P2P default:** a personal VPA pre-fills category **Transfer**; if the user
  has named that VPA before, the merchant line reads **"Transfer to Rahul"**.
- **Most cards are now swipe-right-only.** The empty-category pulse from Phase 2
  only appears on the shrinking set of unmapped merchants.

### 4.1 The learning switch (opt-in, default OFF)

Learning never happens silently. The card carries a **"Remember this merchant"**
switch that **defaults OFF** (review-popup spec §6):

```
Confirm, switch OFF (default)        → commit only. No route created or changed.
Confirm, switch ON                   → upsert a LEARNED route (category + tags).
Confirm, category unchanged AND a    → reinforce that route's hit_count only
  route already matched                (stats on an existing rule; not new learning).
```

When the switch is flipped ON, an inline **scope selector** appears beneath it:

```
┌─────────────────────────────────────────┐
│  Remember this merchant          [● ] ON │
│   Save as:                                │
│   ◉ Just this UPI ID            ← rec.    │  ← EXACT rule on swiggy@icici
│   ○ All "SWIGGY*" merchants               │  ← CONTAINS rule on normalized name
└─────────────────────────────────────────┘
```

- **"Just this UPI ID"** is the default + recommended choice whenever a UPI ID is
  present — it's the unambiguous key. For card-only transactions with no VPA, the
  contains option is promoted to the default instead.
- The switch and selector are **inline on the card** — no separate sheet, no
  interruption. On confirm with the switch on, a tiny pill confirms:
  *"Saved · Swiggy → Food."*
- This replaces the earlier auto-popping `RememberMerchantSheet`; learning is now
  a deliberate, default-off choice the user makes before confirming.

---

## 5. Screen-by-Screen

### 5.1 Merchant Map (Settings → Automation)

**Goal:** one place to see everything the app has learned, teach it manually, and
fix mistakes — without it feeling like a database admin panel.

```
┌─────────────────────────────────────────┐
│  ‹  Merchant Map            + Add rule   │
│  🔍 Search merchants…                    │
│  [ All ][ UPI ][ Card ][ People ][ Seed ]│  ← tab filter (Chip row)
├─────────────────────────────────────────┤
│  LEARNED · 12                            │
│  ┌─────────────────────────────────────┐│
│  │ swiggy@icici            BIZ          ││
│  │ → ● Food  #Swiggy       42 hits   ›  ││  ← RouteRow (tap → RouteEditSheet)
│  ├─────────────────────────────────────┤│
│  │ zomato@axl              BIZ          ││
│  │ → ● Food  #Zomato       31 hits   ›  ││
│  └─────────────────────────────────────┘│
│  PEOPLE · 3                              │
│  ┌─────────────────────────────────────┐│
│  │ 👤 Rahul   9876543210@ybl   P2P      ││  ← PersonRow
│  │ → ● Transfer            18 sends  ›  ││
│  └─────────────────────────────────────┘│
│  SEED · 24                               │
│  ┌─────────────────────────────────────┐│
│  │ contains "UBER"  → ● Transport  67 › ││  ← seed rules (lower priority)
│  └─────────────────────────────────────┘│
└─────────────────────────────────────────┘
```

- **Tabs** filter by route kind: All / UPI / Card / People / Seed. Search is a
  fuzzy filter over pattern, display name, and assigned person name.
- **Sections** group by `source` + class: LEARNED first (the user's own), PEOPLE
  (P2P), then SEED (lowest priority, can be disabled but not deleted — they
  return on reinstall; toggling `enabled=0` is the "delete" for seeds).
- Each row shows **pattern/VPA → category + tags + hit count + class badge**.
- **Sort:** within a section, by `hit_count` desc (most battle-tested on top),
  with `last_seen` as the tiebreak.

### 5.2 Per-rule edit sheet (`RouteEditSheet`)

```
┌─────────────────────────────────────────┐
│  swiggy@icici                       ✕    │
│  BIZ · learned · created from a Jun 12 tx │  ← provenance line
│                                          │
│  Category    ● Food ▾                     │
│  Tags        [#Swiggy ✕] + add            │
│  Match type  [ Exact (UPI) | Contains ]   │  ← segmented; UPI routes default Exact
│  Pattern     swiggy@icici                 │  ← editable for contains/regex
│  Display     Swiggy                        │  ← user-facing label
│  Enabled     [⬤ ]                         │
│                                          │
│  🧪 Test:  [ SWIGGY ORDER 12345     ]    │  ← RuleTester (live)
│            ✓ Would match → Food           │
│                                          │
│  hit count 42 · last seen 2h ago         │
│  [ Delete rule ]                          │  ← confirm: "past tx won't change"
└─────────────────────────────────────────┘
```

- **Rule tester is inline** (not a separate screen): type any merchant string →
  instant ✓/✗ verdict + which category it would assign. The single best feature
  for trust ("will this rule do what I think?").
- **Delete** confirms with the impact note from the spec: *"X past transactions
  used this rule — they won't change."* Routes apply to future tx only (spec §14).
- **Seed rules** open the same sheet but with pattern/type read-only — only
  category, tags, and enabled are editable (you can re-point a seed, not rewrite
  its matcher).

### 5.3 Manual "+ Add rule" flow (`AddRuleFlow`)

For power users pre-empting the first transaction:

```
Step 1  Key:    ◉ UPI ID   ○ Merchant name
        Value:  [ blinkit@icici            ]
Step 2  Category + tags (reuse Phase 1 picker)
Step 3  Match type (auto-suggested: Exact for UPI, Contains for merchant)
Step 4  [ Test ] (optional) → [ Save rule ]
```

Compact, mostly defaulted — most users never open this and instead let the
learning loop build the table for them.

### 5.4 Ledger long-press — "Map this merchant" (`MapMerchantSheet`)

Retroactive teaching from a committed transaction (spec §5.2):

```
Long-press a TxRow →
┌─────────────────────────────────────────┐
│  Map this merchant                       │
│  Swiggy · swiggy@icici                   │
│                                          │
│  Always categorize as:                   │
│  ● Food ▾   [#Swiggy ✕] + add            │  ← pre-filled with the tx's current cat
│                                          │
│  Apply to:                               │
│  ◉ Just this UPI ID                      │
│  ○ All "SWIGGY*" merchants               │
│                                          │
│  [ Cancel ]            [ Save rule ]      │
└─────────────────────────────────────────┘
```

- Reachable on **any** committed row (manual or auto). Lets the user fix a
  miscategorized row *and* prevent the repeat in one gesture.
- Adds a 4th option to the Phase 1 long-press/context menu (which had
  edit/delete/duplicate); on a row that already has a route, the action reads
  **"Edit merchant rule"** and jumps straight to `RouteEditSheet`.

### 5.5 Batch suggestion card (`BatchSuggestionCard`)

Surfaces after the Review Popup drains, when ≥3 tx share an unmapped merchant
(spec §5.3):

```
┌─────────────────────────────────────────┐
│  💡 You've seen ZEPTO 5× this month       │
│     Currently: Uncategorized              │
│     [ Map for all future ones → ]         │  ← opens MapMerchantSheet pre-filled
│                                       ✕   │  ← dismiss (snoozes 30 days)
└─────────────────────────────────────────┘
```

- Appears at the **top of the Dashboard** (below the pending banner) and as the
  **last card** in the popup stack if the queue produced one.
- Dismiss snoozes that specific merchant suggestion so it isn't nagging.

### 5.6 People section (P2P)

Personal VPAs get a friendlier surface than raw phone-number handles:

- In the Merchant Map, the **People** tab lists `PersonRow`s — `👤 Name · VPA ·
  send count`. Tapping opens `RouteEditSheet` with a **name** field instead of a
  display label, and category locked to a transfer-type default unless changed.
- **Naming flow:** naming is opt-in like every other route. When the user flips
  **"Remember this merchant"** ON for a P2P transfer, the scope selector is
  replaced by a **name field** — *"Who is 9876543210@ybl?"*. Once named (here, or
  from the Map / long-press), all future transfers show **"Transfer to Rahul"**
  (spec §10). With the switch OFF (default), the VPA is committed un-named and no
  person route is created. No Contacts permission is ever requested.

---

## 6. States Matrix (new surfaces)

| Surface | Loading | Empty | Error | Special |
| :--- | :--- | :--- | :--- | :--- |
| Merchant Map | skeleton rows | "No rules yet — confirm a few transactions" | — | seed-only (fresh install) |
| RouteEditSheet | — | n/a | save-fail toast | seed = pattern read-only |
| RuleTester | — | "type a merchant to test" | invalid regex warning | no-match verdict |
| Learn switch + scope | — | n/a (off by default) | save-fail → retry pill | no-UPI → promote contains; P2P → name field |
| MapMerchantSheet | — | n/a | save-fail toast | existing route → "Edit rule" mode |
| BatchSuggestionCard | — | hidden (none qualify) | — | snoozed → suppressed 30d |
| People | skeleton rows | "No personal transfers yet" | — | unnamed VPA → "Name this person" |

---

## 7. Accessibility & Polish (Phase 3 additions)

- [ ] `UpiClassBadge` carries an `accessibilityLabel` (e.g. "Personal transfer")
      — class is conveyed by text, never color alone.
- [ ] The `✓ route` pre-fill marker is announced ("category from saved rule").
- [ ] The "Remember this merchant" switch is a labelled control with its state
      announced ("off by default"); its scope selector is a proper radio group.
- [ ] Rule tester verdict announced via live region as the user types (debounced).
- [ ] Long-press has an accessible equivalent (row "More" button → same sheet).
- [ ] Merchant Map search is labelled; tab filters are a proper tablist.
- [ ] P2P names are user-entered free text — render safely (no markdown/HTML).

---

## 8. Build Order for the Phase 3 UI Layer

1. **Category pre-fill in `ReviewCard`** + the `✓ route` marker (pure data change
   on the existing component).
2. **`UpiClassBadge`** + surface UPI ID on the card and `TxRow`.
3. **Learning switch on `ReviewCard`** — the inline "Remember this merchant"
   toggle (default OFF) + scope selector; upsert a LEARNED route on confirm only
   when it's on.
4. **`MerchantMapScreen`** — list + tabs + search (replaces the basic Phase 2
   routes manager).
5. **`RouteEditSheet`** + the inline **`RuleTester`**.
6. **`MapMerchantSheet`** from Ledger long-press (+ "Edit rule" variant).
7. **`AddRuleFlow`** (manual add) — lower priority, power-user.
8. **`BatchSuggestionCard`** (Dashboard + popup tail).
9. **People section** + P2P naming flow.
10. **States + a11y pass**, verify seeds are disable-not-delete.

---

### Open UI decisions (quick to answer)
1. **Seed deletion:** disable-only (recommended — seeds return on reinstall) vs.
   allow true delete?
2. **Learn-scope default:** always lead with "Just this UPI ID" when a VPA exists
   (recommended), or remember the user's last scope choice? (The switch itself
   stays OFF by default regardless.)
3. **Batch suggestion placement:** Dashboard card + popup tail (both), or popup
   tail only to avoid Dashboard clutter?
