# Offline Ledger — Phase 3: Smart Merchant Mapping & Learned Categorization

> Phase 3 makes the app learn. Phase 2 has seed routes for known merchants
> (Swiggy, Zomato, Uber…). Phase 3 adds user-taught routes built from real
> transactions — so once you map a merchant or UPI ID to a category, every
> future transaction from that source is categorized automatically.
>
> **No LLM, no server.** Pure deterministic matching against a growing local
> routing table. Same pipeline as Phase 2 — Phase 3 makes the categorizer smarter.
>
> **Review Popup:** Phase 3's contribution is category pre-fill. When a merchant
> route matches, the popup card is pre-filled with category + tags — user just
> swipes right. **Learning is opt-in:** each card has a "Remember this merchant"
> switch that **defaults OFF** — the app never creates a route unless the user
> turns it on for that transaction. **Nothing auto-commits** — every parsed
> message is reviewed before it touches the ledger. See
> `plan/features/review-popup/spec.md`.

---

## 0. The Core Idea

```
Transaction arrives with: UPI ID "swiggy@icici" or merchant "SWIGGY ORDERS"
         ↓
Categorizer looks up merchant_routes (priority order)
         ↓
   Match found?  → category + tags PRE-FILLED on the review card
   No match?     → review card with empty category → user assigns one
         ↓
   ALWAYS → Review Popup (nothing auto-commits) → user confirms → committed
         ↓
   If "Remember this merchant" was switched ON (default OFF) for that card
                 → route saved → next time the category arrives pre-filled
```

The routing table **grows only from corrections you choose to save** — the
"Remember this merchant" switch on each card defaults OFF, so no route is ever
created silently. After a few weeks of opting in on the merchants you care about,
nearly everything arrives **pre-filled** (never auto-committed — you still
confirm each one).

---

## 1. Why UPI ID is the Better Key

Bank SMS and card receipts mangle merchant names:

| Same merchant | What appears in SMS |
| :--- | :--- |
| Swiggy | `SWIGGY ORDER`, `SWIGGY*12345`, `SWIGGY TECHNOLOGIES PVT`, `SWI*FOOD` |
| Uber | `UBER*TRIP`, `UBER BV`, `UBER INDIA SYS`, `UB*RIDE` |
| Zepto | `KIRANAKART`, `ZEPTO ORDER`, `ZEPTO APP` |

A UPI ID is exact and stable:
- `swiggy@icici` is always Swiggy, forever
- `6362363634@ybl` is always Zepto (their business VPA)
- `ubertrip@hdfcbank` is always Uber

**Matching by UPI ID is 100% confident. Matching by merchant name needs fuzzy logic.**
Phase 3 extracts UPI ID from every message that has one, and treats it as the
primary key for routing.

---

## 2. UPI ID Classification

Not all UPI IDs are the same. Classify before routing:

```
swiggy@icici        → BUSINESS  — known merchant VPA
zomato@axl          → BUSINESS
9876543210@ybl      → PERSONAL  — phone number = P2P transfer
username@okaxis     → PERSONAL  — non-numeric, non-business
bescom@paytm        → UTILITY   — electricity/utility bills
govt.tax@sbi        → GOVERNMENT
```

**Detection rules:**
- All-digit prefix (e.g. `9876543210@ybl`) → PERSONAL (P2P transfer)
- Prefix in known business list (seed + learned) → BUSINESS
- Keywords in prefix: `tax`, `govt`, `municipality` → GOVERNMENT
- Keywords in prefix: `electricity`, `water`, `gas`, power board names → UTILITY
- Anything else → unknown → Review Queue

**Why it matters:** PERSONAL UPI IDs default to category **Transfer** (P2P),
not a spend category. UTILITY IDs default to **Bills**. This classification
fires even before the user teaches a specific route.

```ts
// src/ingestion/upiClassifier.ts

type UpiClass = 'BUSINESS' | 'PERSONAL' | 'UTILITY' | 'GOVERNMENT' | 'UNKNOWN'

function classifyUpiId(vpa: string): UpiClass {
  const [prefix, provider] = vpa.toLowerCase().split('@')
  if (/^\d{10}$/.test(prefix)) return 'PERSONAL'
  if (KNOWN_BUSINESS_PREFIXES.has(prefix)) return 'BUSINESS'
  if (UTILITY_KEYWORDS.some(k => prefix.includes(k))) return 'UTILITY'
  if (GOVT_KEYWORDS.some(k => prefix.includes(k))) return 'GOVERNMENT'
  return 'UNKNOWN'
}
```

---

## 3. Merchant Name Normalization

For card transactions (no UPI ID), the raw merchant string must be cleaned
before matching:

```
Raw:       "SWIGGY TECHNOLOGIES PVT LTD*ORDER123"
Normalized: "SWIGGY"

Raw:       "UBER* TRIP BV AMSTERDAM"
Normalized: "UBER"

Raw:       "AMAZON SELLER SERVICES 4521"
Normalized: "AMAZON"
```

**Normalization pipeline:**

```ts
function normalizeMerchant(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[*\/\\]/g, ' ')             // split on *, /, \
    .replace(/\b(PVT|LTD|INC|BV|INDIA|TECHNOLOGIES|SERVICES|ORDERS?|ONLINE|APP)\b/g, '')
    .replace(/\b[A-Z0-9]{6,}\b/g, '')    // strip order/ref IDs (long alphanumeric tokens)
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')[0]                        // take first meaningful token
}
```

This isn't perfect — the learning loop corrects edge cases over time.
The normalized name is stored in `raw_messages.parsed_json` for routing and display.

---

## 4. The Match Hierarchy

Categorizer evaluates rules in this fixed priority order. First match wins.

```
Priority 1 — UPI ID exact match (LEARNED or SEED)
  pattern: "swiggy@icici", match_type: EXACT
  Confidence bonus: +0.15 (UPI IDs are unambiguous)

Priority 2 — UPI classification default
  PERSONAL UPI → Transfer category (default)
  UTILITY  UPI → Bills category (default)
  (skipped if Priority 1 matched)

Priority 3 — Normalized merchant exact match (LEARNED)
  pattern: "SWIGGY", match_type: EXACT
  User explicitly taught this one

Priority 4 — Normalized merchant exact match (SEED)
  Same shape, lower priority than user rules so user can override seeds

Priority 5 — Merchant contains / substring (SEED or LEARNED)
  pattern: "ZOMATO", match_type: CONTAINS
  Catches "ZOMATO ORDER 5432", "ZOMATO*FOOD"

Priority 6 — Regex (SEED only, for complex patterns)
  pattern: "/AMAZON\.?IN/i", match_type: REGEX

Priority 7 — No match → Review Queue
```

Multiple rules can match; only the highest-priority one is applied.
Tie on priority → higher `hit_count` wins (more battle-tested rule).

---

## 5. The Learning Loop

This is the core Phase 3 mechanic. Three trigger points:

### 5.1 From the Review Popup (primary) — opt-in per card

Learning is **off by default**. Each review card carries a **"Remember this
merchant" switch, default OFF**:

```
┌───────────────────────────────────────────┐
│  −₹420                          BIZ        │
│  Swiggy · swiggy@icici                      │
│  Category   ● Food ▾              ✓ route   │
│  Tags       [#Swiggy ✕] + add               │
│                                             │
│  Remember this merchant          [  ●] OFF  │  ← default OFF
│   └ Save as:  ◉ Just this UPI ID            │  ← scope, shown only when ON
│              ○ All "SWIGGY*" merchants      │
│                                             │
│        [ ✎ Edit ]        [ ✓ Confirm ]      │
└───────────────────────────────────────────┘
```

- **OFF (default):** Confirm commits the transaction only. **No route is created
  or changed** — the app learns nothing unless asked.
- **ON:** Confirm upserts a LEARNED route using the card's final category + tags.
  A scope selector appears:
  - **Just this UPI ID** — EXACT rule on `swiggy@icici` (default + recommended
    whenever a VPA is present; it's the unambiguous key).
  - **All "SWIGGY*" merchants** — CONTAINS rule on the normalized merchant name
    (promoted to the default for card-only transactions with no VPA).
- **Reinforcement of an existing route** (incrementing `hit_count` / `last_seen`
  when a pre-filled category is confirmed unchanged) stays automatic — it only
  updates stats on a rule the user already created, never categorization, and
  never creates a new rule. Only *route creation* is gated by the switch.

This replaces the auto-popping "Remember this merchant?" sheet from earlier
drafts: the control lives **inline on the card**, defaults off, and never
interrupts the flow.

### 5.2 From the Ledger (secondary — retroactive)
Long-press any transaction row → "Map this merchant":

```
Tap & hold on a committed transaction
  → bottom sheet: "Always categorize [merchant/UPI] as [current category]?"
  → creates a rule using current category + tags as defaults
  → optional: override category/tags before saving
```

Useful for fixing a transaction that was committed into the wrong category AND
creating a rule to prevent the same mistake going forward.

### 5.3 Batch suggestion (passive)
After the Review Queue drains, if 3+ transactions share the same unmapped
merchant → surface a suggestion card:

```
┌───────────────────────────────────────────┐
│  💡 You've seen ZEPTO 5 times this month  │
│     Currently: Uncategorized               │
│     [ Map once for all future ones → ]    │
└───────────────────────────────────────────┘
```

Tapping opens the mapping flow pre-filled with that merchant.

---

## 6. merchant_routes Table (Phase 3 enhancements)

Phase 2 designed the base table. Phase 3 adds columns and refines behavior:

```sql
ALTER TABLE merchant_routes ADD COLUMN upi_id       TEXT;   -- exact VPA for UPI routes
ALTER TABLE merchant_routes ADD COLUMN display_name TEXT;   -- "Swiggy" (user-facing label)
ALTER TABLE merchant_routes ADD COLUMN upi_class    TEXT;   -- BUSINESS/PERSONAL/UTILITY/GOVT
ALTER TABLE merchant_routes ADD COLUMN note         TEXT;   -- user annotation ("my salary")
ALTER TABLE merchant_routes ADD COLUMN last_seen    INTEGER;-- epoch ms of most recent match
ALTER TABLE merchant_routes ADD COLUMN created_from TEXT;   -- transaction_id that triggered learning
```

Full column picture after Phase 3:

| Column | Purpose |
| :--- | :--- |
| `id` | PK UUID |
| `upi_id` | exact VPA — primary key for UPI routes (nullable for card routes) |
| `match_type` | EXACT / CONTAINS / REGEX |
| `pattern` | normalized merchant string or regex |
| `display_name` | human label shown in UI ("Swiggy", "Zepto") |
| `category_id` | FK → categories |
| `tag_ids` | comma-separated tag IDs to auto-attach |
| `upi_class` | BUSINESS / PERSONAL / UTILITY / GOVERNMENT |
| `priority` | evaluation order (lower = higher priority) |
| `source` | SEED / LEARNED |
| `hit_count` | number of matched transactions |
| `last_seen` | last match timestamp |
| `enabled` | 0/1 |
| `note` | user annotation |
| `created_from` | transaction_id that first created this rule |

**Index:**
```sql
CREATE UNIQUE INDEX idx_routes_upi ON merchant_routes(upi_id) WHERE upi_id IS NOT NULL;
CREATE INDEX idx_routes_pattern ON merchant_routes(pattern, match_type);
```

---

## 7. Parsed Fields: What Gets Extracted

The Phase 2 parser already extracts `merchant`. Phase 3 expands what's captured
and stored in `raw_messages.parsed_json`:

```ts
interface ParsedMessage {
  amount:       number | null
  type:         'DEBIT' | 'CREDIT' | null
  merchant:     string | null        // raw merchant string from SMS
  merchantNorm: string | null        // normalized (Phase 3)
  upiId:        string | null        // full VPA e.g. "swiggy@icici" (Phase 3)
  upiClass:     UpiClass | null      // BUSINESS/PERSONAL/... (Phase 3)
  accountLast4: string | null
  balance:      number | null
  refId:        string | null        // UPI ref / txn ID
  timestamp:    number | null
}
```

UPI ID is extracted by parser rules that look for patterns like:
- `to VPA swiggy@icici`
- `UPI/swiggy@icici/`
- `to swiggy@icici`
- `VPA: swiggy@icici`

---

## 8. Confidence Score Update (Phase 3)

Extend the Phase 2 confidence formula with route quality:

```
Base score (Phase 2):
  amount found       → +0.50
  type found         → +0.25
  merchant found     → +0.15

Phase 3 additions:
  upiId found        → +0.05  (replaces merchant bonus if higher)
  UPI route matched  → +0.15  (UPI exact match is very reliable)
  learned route hit  → +0.10  (user explicitly taught this)
  seed route hit     → +0.05
  upi class default  → +0.08  (P2P/utility classification)
```

Confidence **never auto-commits** — every transaction goes through the Review
Popup (see `features/review-popup/spec.md`). The score only sets **pre-fill
quality and queue ordering**: `amount + type + upiId + UPI route` ≈ 1.0 → a fully
pre-filled card the user swipes right in a second; `amount + type +
contains-match` ≈ 0.75 → a card with the category pre-filled but flagged for a
closer look; a low score → an empty-category card needing manual assignment.

---

## 9. Merchant Map Manager (Settings UI)

The configuration hub for all merchant routes.

```
┌─────────────────────────────────────────┐
│  ‹  Merchant Map         + Add rule      │
│                                          │
│  🔍 Search merchants…                    │
│                                          │
│  [ UPI Rules ] [ Card Rules ] [ Seed ]  │  ← tab filter
│                                          │
│  LEARNED (12)                            │
│  ┌─────────────────────────────────────┐│
│  │ swiggy@icici                         ││
│  │ → Food  #Swiggy         42 hits  ›   ││  ← tap to edit
│  ├─────────────────────────────────────┤│
│  │ zomato@axl                           ││
│  │ → Food  #Zomato         31 hits  ›   ││
│  ├─────────────────────────────────────┤│
│  │ 9876543210@ybl           (Personal)  ││
│  │ → Transfer  #Rahul       18 hits  ›  ││  ← P2P mapped to a person
│  └─────────────────────────────────────┘│
│                                          │
│  SEED (24)                               │
│  ┌─────────────────────────────────────┐│
│  │ contains "UBER"                      ││
│  │ → Transport  #Cab        67 hits  ›  ││
│  └─────────────────────────────────────┘│
└─────────────────────────────────────────┘
```

**Per-rule edit sheet:**
- Change category + tags
- Change match type (exact ↔ contains) and pattern
- Toggle enabled/disabled
- See hit count + last seen + which transaction created it
- Delete (with confirmation: "X past transactions used this rule — they won't change")
- Test: enter a sample merchant string → shows whether this rule would match

**"+ Add rule" manual flow:**
For power users who want to pre-emptively add a rule before the first transaction:
1. Enter UPI ID or merchant name
2. Set category + tags
3. Choose match type
4. Save

---

## 10. P2P / Personal Transfer Handling

Personal UPI IDs (phone number VPAs) deserve special treatment — they're money
transfers to people, not merchant spends.

When a P2P transfer is detected:
- Default category: **Transfer** (or user's configured P2P category)
- The `display_name` in the route can be the person's name: "9876543210@ybl → Rahul"
- After the user confirms once and names the person, future transfers to that
  number show "Transfer to Rahul" automatically
- These routes appear in a dedicated "People" section of the Merchant Map

This is effectively a lightweight contact-to-transaction mapping without needing
Contacts permission.

---

## 11. Seed Route Expansion

Phase 2 had a basic seed list. Phase 3 ships a comprehensive seed set covering
common Indian UPI IDs and merchant patterns:

**UPI IDs (exact, BUSINESS class):**
```
swiggy@icici, swiggy@ibl          → Food, #Swiggy
zomato@axl, zomato@hdfcbank       → Food, #Zomato
ubertrip@hdfcbank, uber@razorpay  → Transport, #Uber
ola@hdfcbank, olacabs@kotak       → Transport, #Ola
rapido@hdfcbank                   → Transport, #Rapido
amazon@apl, amazon@icici          → Shopping, #Amazon
flipkart@axisbank, flipkart@ybl   → Shopping, #Flipkart
bigbasket@hdfcbank                → Groceries, #BigBasket
blinkit@icici, grofers@icici      → Groceries, #Blinkit
zepto@icici, 6362363634@ybl       → Groceries, #Zepto
bookmyshow@icici                  → Entertainment, #BookMyShow
inoxmovies@hdfcbank               → Entertainment, #INOX
jio@hdfcbank, jio@icici           → Bills, #Jio
airtel@airtel, airtel@axis        → Bills, #Airtel
netflixinc@ybl                    → Entertainment, #Netflix
spotify@icici                     → Entertainment, #Spotify
```

**Merchant contains (CARD, BUSINESS class):**
```
SWIGGY     → Food
ZOMATO     → Food
UBER       → Transport
OLA        → Transport
AMAZON     → Shopping
FLIPKART   → Shopping
BIGBASKET  → Groceries
BLINKIT    → Groceries
ZEPTO      → Groceries
INSTAMART  → Groceries (Swiggy Instamart)
```

**UTILITY UPI keyword patterns:**
```
bescom, tsspdcl, msedcl, bses, adani.*electric   → Bills, #Electricity
mcgm, bwssb, .*water.*                            → Bills, #Water
indane, hp.*gas, bharatgas                        → Bills, #Gas
```

Seed routes are marked `source = 'SEED'` and `priority` = high number (100+)
so user-learned routes always win.

---

## 12. Feature Checklist (Phase 3 Definition of Done)

### Extraction & classification
- [ ] UPI ID extraction from parsed messages (all common formats)
- [ ] UPI class detection (BUSINESS / PERSONAL / UTILITY / GOVERNMENT)
- [ ] Merchant name normalization pipeline
- [ ] `parsed_json` schema extended with `upiId`, `upiClass`, `merchantNorm`

### Routing & matching
- [ ] 6-level match hierarchy implemented in `categorizer.ts`
- [ ] UPI ID exact match (highest priority)
- [ ] UPI class default routing (PERSONAL → Transfer, UTILITY → Bills)
- [ ] Normalized merchant exact match (learned)
- [ ] Merchant contains/regex (seed)
- [ ] `merchant_routes` schema migration (new columns)
- [ ] Unique index on `upi_id`

### Confidence scoring
- [ ] Phase 3 confidence additions (UPI match bonus, learned route bonus)
- [ ] Confidence drives pre-fill quality + queue ordering only (NO auto-commit)

### Learning loop
- [ ] "Remember this merchant" switch on each review card, **default OFF**
- [ ] Switch ON reveals scope selector (Just this UPI ID / All "SWIGGY*")
- [ ] Route upsert on confirm ONLY when the switch is on (source = LEARNED)
- [ ] Existing-route reinforcement (hit_count/last_seen) stays automatic
- [ ] Ledger long-press → "Map this merchant" sheet (explicit opt-in)
- [ ] Batch suggestion card (3+ same merchant, unmapped) — explicit opt-in

### Merchant Map Manager (Settings)
- [ ] List with UPI/Card/Seed tab filter + search
- [ ] Per-rule edit sheet (category, tags, pattern, type)
- [ ] Enabled/disabled toggle
- [ ] Hit count + last seen + created-from link
- [ ] Rule tester (enter merchant → see if it matches)
- [ ] Manual "+ Add rule" flow
- [ ] Delete with impact note

### P2P handling
- [ ] Personal UPI ID detection
- [ ] Name assignment for personal VPAs
- [ ] "People" section in Merchant Map

### Seed data
- [ ] Expanded seed UPI IDs (common Indian apps)
- [ ] Expanded seed merchant contains patterns
- [ ] Utility keyword patterns

---

## 13. Build Order

1. **UPI ID extraction** — extend parser, verify against real SMS samples.
2. **UPI classification** — PERSONAL/BUSINESS/UTILITY detection.
3. **Merchant normalization** — build + test against messy real-world strings.
4. **Match hierarchy** — implement 6 levels in `categorizer.ts`, unit test each.
5. **Schema migration** — add columns to `merchant_routes`, build new DAO methods.
6. **Confidence score update** — retune thresholds with new bonuses.
7. **Seed data expansion** — import the full UPI ID + merchant seed list.
8. **Review-card learning switch** — the inline "Remember this merchant" toggle
   (default OFF) + scope selector; upsert a LEARNED route on confirm only when on.
9. **Merchant Map Manager UI** — list + edit + test.
10. **Ledger long-press map flow** + batch suggestion card.
11. **P2P name assignment** + People section.

---

## 14. What Phase 3 Does NOT Do

- ❌ Auto-commit any transaction — everything is reviewed in the popup first
- ❌ Create or change a route without the user opting in — the "Remember this
  merchant" switch is OFF by default; the app never learns a pattern silently
- ❌ LLM-based parsing or category inference (if that comes, it's a separate phase)
- ❌ Importing contacts to resolve phone UPI IDs automatically (privacy; manual
  naming only)
- ❌ Sharing merchant maps between users / cloud sync
- ❌ Modifying past committed transactions when a route is created (routes apply
  to future transactions only — past data is immutable)

---

## 15. Relationship to Other Phases

```
Phase 2: seed routes + on-open SMS read → basic auto-categorization
Phase 3: UPI ID extraction + learned routes → smart, self-improving categorization
Phase 4: real-time delivery → same Phase 3 categorization, just faster

Phase 3 sits between 2 and 4 naturally:
  better categorization → less Review Queue noise → real-time delivery (Phase 4)
  actually feels automatic instead of just fast
```

