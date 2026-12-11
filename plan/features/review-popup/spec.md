# Review Popup — Cross-Phase Design

> A card-stack popup that appears on every app open when SMS transactions are
> pending. Every transaction ingested from SMS passes through this before
> committing to the ledger — nothing auto-commits silently.
>
> This is a cross-phase feature. It ships in Phase 2 (basic), gets category
> pre-fill in Phase 3, and LLM category suggestions in Phase 5. The component
> and interaction model are identical across all phases — only the pre-fill
> richness improves.

---

## 0. Core Principle Change (affects all phases)

The previous pipeline had a confidence-based auto-commit path:

```
OLD: parse → confidence ≥ threshold → auto-commit silently
                        ↓ below
                    Review Queue screen
```

With the review popup, **nothing auto-commits from SMS**:

```
NEW: parse → confidence → ALWAYS PENDING → popup card on next open
```

Confidence still matters — it now determines **pre-fill quality** rather than
whether to commit. A high-confidence transaction shows a fully pre-filled card
the user swipes right in one second. A low-confidence one shows an incomplete
card that needs a tap to edit before confirming.

---

## 1. When It Appears

- On every app foreground (active state change) if `pending_count > 0`.
- Appears as a **bottom sheet that slides up** over whichever tab is active.
- Does not interrupt mid-action (e.g., if the user is mid-typing in the Add
  Transaction form, wait until that modal is dismissed first).
- Persists across opens — dismissed without reviewing = returns next open.
- App icon badge shows pending count (when OS permits).

---

## 2. Card Anatomy

Each pending transaction is one card. Content varies by phase:

```
┌─────────────────────────────────────────┐
│  Pending · 3 of 7          ━━━━━━━░░░░  │  ← counter + progress bar
├─────────────────────────────────────────┤
│                                          │
│  −₹420                                   │  ← signed amount (debit red/credit green)
│  Swiggy · Today 2:14 PM                  │  ← merchant + timestamp
│                                          │
│  Category   ● Food ▾                     │  ← pre-filled (Phase 3+), tappable
│  Tags        [#Swiggy ✕] + add           │  ← pre-filled (Phase 3+)
│  Note        Add a note…                 │
│                                          │
│  ─────────────────────────────────────  │
│  VM-HDFCBK: "Rs.420 debited …"   ›       │  ← raw SMS (collapsed, tap to expand)
│                                          │
├─────────────────────────────────────────┤
│       [ ✎ Edit ]        [ ✓ Confirm ]    │
└─────────────────────────────────────────┘
     ↑ swipe left          swipe right ↑
    (edit)                  (confirm)
```

### What's on the card by phase

| Field | Phase 2 | Phase 3 | Phase 5 |
| :--- | :--- | :--- | :--- |
| Amount | ✅ pre-filled | ✅ | ✅ |
| Type (sign + color) | ✅ | ✅ | ✅ |
| Merchant name | ✅ if parsed | ✅ | ✅ LLM fills gaps |
| Category | Empty — user must pick | ✅ pre-filled from route | ✅ LLM suggests if no route |
| Tags | Empty | ✅ pre-filled from route | ✅ |
| Raw SMS | ✅ always visible | ✅ | ✅ |
| AI badge | — | — | ✦ if LLM-sourced |

A card with missing category is visually **incomplete** — the category row
pulses/highlights subtly. Swiping right on an incomplete card is soft-blocked
with a gentle haptic and a nudge: "Add a category to confirm."

---

## 3. Swipe Interactions

```
Swipe RIGHT  →  Confirm as-is
               ✓ Transaction committed to ledger
               3s undo toast appears

Swipe LEFT   →  Inline edit mode (see §4)
               Card expands in-place, fields become editable
               No navigation away — stays in the stack

Tap [✓ Confirm]  →  Same as swipe right
Tap [✎ Edit]     →  Same as swipe left (open full form if needed)
```

**Blocking swipe right:**
- Category is empty AND phase ≥ 3 (where category is expected) → soft block,
  haptic, category row highlights.
- Amount is null (parse totally failed) → hard block, only option is edit or
  dismiss.

**Stack depth cue:** the next 1–2 cards peek behind the current card (slightly
lower, slightly scaled down) so the user can see how deep the stack is.

---

## 4. Inline Edit Mode (swipe left)

Rather than navigating to the full Add/Edit form for every correction, swipe
left expands the card in-place:

```
┌─────────────────────────────────────────┐
│  Pending · 3 of 7          ━━━━━━━░░░░  │
├─────────────────────────────────────────┤
│  −₹420  ▸ tap to change                 │  ← amount tappable (opens keypad)
│  [Debit ●] [Credit ○]                   │  ← type toggle inline
│                                          │
│  Category  ┌─────────────────────────┐  │
│            │ ● Food              ▾   │  │  ← tap → bottom sheet picker
│            └─────────────────────────┘  │
│  Tags      [#Swiggy ✕] + add            │
│  Note      [ Add a note…             ]  │
│  When      Today, 2:14 PM            ▸  │
│                                          │
│       [ Cancel ]        [ ✓ Confirm ]    │
└─────────────────────────────────────────┘
```

For 90% of corrections (wrong category, add a tag, add a note) this is enough.
"Full form" button available for edge cases (change profile, change date
significantly) — tapping it opens the full Add/Edit modal pre-filled.

---

## 5. Stack Behaviour (Multiple Pending Cards)

- Cards render as a visual stack (3 cards max visible, rest queued).
- **Progress bar** at top: fills left-to-right as cards are confirmed/dismissed.
- **Counter:** "3 of 7" — always visible so the user knows the scope.
- Confirmed card animates out to the right; next card slides up from behind.
- Dismissed/skipped card animates out to the left; also slides next card up.

**Skipping a card (without confirming or editing):**
- Swipe down on the card → moves it to the back of the stack.
- After all other cards are processed, skipped cards resurface.
- If user closes the popup with skipped cards remaining → they stay PENDING and
  the popup returns next open.

**Batch approve:**
A "Confirm all" button appears when all visible cards are fully pre-filled
(category + amount + type all present). Single tap approves the whole batch
with one confirmation alert: "Confirm 5 transactions? (₹2,840 total)".
Each individual transaction still gets an undo window.

---

## 6. Learning Trigger Integration (Phase 3)

Learning is **opt-in and OFF by default.** Each card carries a "Remember this
merchant" switch (default OFF); confirm acts on its state:

```
Switch OFF (default), confirm
  → commit the transaction only. No route created or changed — ever.

Switch ON, confirm
  → upsert merchant_route (LEARNED) from the card's final category + tags,
    at the chosen scope (Just this UPI ID / All "MERCHANT*").

Confirm, category unchanged AND a route already matched
  → reinforce that existing route (hit_count++/last_seen) regardless of switch
  → this is stats on a rule the user already owns, not new learning.
```

The switch + scope selector are **inline on the card** (Phase 3 ui §4.1) — there
is no auto-popping prompt. The app never creates or edits a route unless the user
turns the switch on for that transaction. See `phase3/spec.md §5`.

---

## 7. Dismiss Behaviour

Closing the popup (tap backdrop, swipe down on the sheet):
- All unreviewed cards stay PENDING.
- Dashboard badge shows count.
- Popup returns on next app open.
- No data is lost, no transactions committed.

There is no "dismiss all" or "reject all" — individual dismissal is intentional.
To permanently reject a transaction (e.g. a spam SMS that got through):
- Swipe left on the card → Edit mode → "Dismiss" button (marks raw_message
  IGNORED, no transaction created).

---

## 8. Dashboard Integration

When pending count > 0, the Dashboard shows a persistent card above everything
else:

```
┌─────────────────────────────────────────┐
│  ⏳  7 transactions pending review    ›  │  ← tap → opens popup immediately
└─────────────────────────────────────────┘
```

- Tapping it opens the review popup immediately (same as app open trigger).
- The card shows total pending amount: "7 transactions · ₹4,240 unreviewed".
- Disappears when count hits 0.
- Pending transactions are **excluded from dashboard totals and charts** until
  committed (they're unverified data).

---

## 9. Suggested Improvements

Things not in the original brief but worth having:

**1. Time context header**
If oldest pending transaction is > 2 days old, show age context on the popup:
```
"You have 7 transactions from the last 4 days"
```
Makes the review feel less daunting when returning after a few days away.

**2. Per-card undo (3s window)**
After swiping right to confirm, a toast at the bottom: "Confirmed ₹420 · UNDO".
3-second window. Tap undo → transaction uncommitted, card returns to top of stack.
Essential safety net for a swipe-based UI on financial data.

**3. Soft-block incomplete cards, not hard block**
Rather than blocking swipe-right entirely when category is missing, just dim
the confirm button and show a one-line prompt: "Category missing — swipe left
to add or confirm without one." User can override and confirm anyway — some
transactions genuinely don't need a category.

**4. Batch approve with filter**
"Confirm all fully categorized (5)" — approves only the complete cards, leaves
the 2 incomplete ones in the stack for manual review. Better than all-or-nothing.

**5. Duplicate detection warning**
If a pending card looks like it duplicates an already-committed transaction
(same amount + type + merchant within 24h), show a warning banner on the card:
"Possible duplicate of ₹420 Swiggy from yesterday". User can still confirm.

**6. Note shortcut from raw SMS**
One-tap button on the expanded raw SMS: "Copy to note" — pastes the cleaned
merchant line into the note field. Saves typing for unusual transactions.

---

## 10. Phase-by-Phase Rollout

| Phase | What the popup shows | What changes |
| :--- | :--- | :--- |
| **2** | Amount, type, merchant (partial), empty category | Ships the popup; category must be manually picked every time |
| **3** | + category pre-filled from merchant route | Most cards need just a swipe right; learning loop wired to confirm |
| **5** | + LLM fills merchant gaps, suggests category when no route | AI badge; even first-time merchants have a suggested category |

The component is built once in Phase 2. Phases 3 and 5 just improve the data
that pre-fills it.

---

## 11. Pipeline Changes (all phases)

Remove from `queue.ts`:
```ts
// DELETE — no longer used
if (confidence >= AUTO_COMMIT_THRESHOLD && autoCommitEnabled()) {
  await commitTransaction(...)
}
```

Replace with:
```ts
// Every SMS-sourced message → PENDING, always
await rawMessagesDAO.setStatus(msg.id, 'PENDING', parsed, confidence)
// UI layer (popup) handles commit via user action
```

`raw_messages.status` values in use after this change:
- `NEW` → being processed
- `IGNORED` → pre-filter rejected it (not financial)
- `PENDING` → awaiting user review in popup
- `COMMITTED` → user confirmed, transaction created
- `FAILED` → parse error, moved to stack as incomplete card

`AUTO_COMMIT_THRESHOLD` and `autoCommitEnabled()` settings can be removed
entirely — or retained as a future "trust mode" for power users, but off by
default and not part of Phase 2 scope.

---

## 12. Files Affected Across Phases

| File | Change |
| :--- | :--- |
| `src/ingestion/queue.ts` | Remove auto-commit branch; always set PENDING |
| `src/features/review-popup/ReviewStack.tsx` | New — the card stack component |
| `src/features/review-popup/ReviewCard.tsx` | New — single card with inline edit |
| `src/features/review-popup/useReviewQueue.ts` | New — queue state, confirm/skip/dismiss |
| `app/_layout.tsx` | Mount popup trigger on AppState active |
| `src/features/dashboard/PendingBanner.tsx` | New — the dashboard pending card |
| `src/dao/rawMessages.ts` | `getPendingMessages()`, `commitMessage()`, `ignoreMessage()` |
| `phase2/spec.md` | Remove auto-commit section, reference this doc |
| `phase3/spec.md` | Note category pre-fill wired to confirm, learning trigger |
| `phase5/spec.md` | Note LLM suggestion pre-fills card; remove LLM auto-commit threshold |
