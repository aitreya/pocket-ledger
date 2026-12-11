# Offline Ledger — Phase Planning

> **These are working design notes, not user documentation.** They were written
> before and during the build. Some phases (real-time capture, LLM parsing, cloud
> sync) aren't built, and parts of the built ones changed along the way. The code
> and the top-level README describe what the app does today. Newer notes not in
> the tree below: `features/multi-source-ingestion.md`, `features/email-*.md`
> (email alerts) and `redesign/` (the visual redesign).

This directory contains comprehensive planning docs for each phase of the project.
Every phase has a **`spec.md`** (what it builds + data/logic) and a **`ui.md`**
(how it looks + interacts). Cross-phase features live under `features/`.

## Structure

```
plan/
├── README.md
├── features/                       → cross-cutting concerns (span phases)
│   ├── onboarding.md               → first-run welcome + workspace setup (Phase 1)
│   ├── backup-restore.md           → lossless local backup/restore (pre–Phase 6 safety net)
│   ├── build-release.md            → EAS profiles, sideload, migrations, OTA
│   ├── ingestion-architecture.md   → plug-and-play MessageSource pipeline (Phase 2 + 4)
│   └── review-popup/
│       └── spec.md                 → the card-stack review popup (Phase 2/3/5)
├── phase1/  spec.md + ui.md        → manual ledger + CSV export (the foundation)
├── phase2/  spec.md + ui.md        → automated SMS ingestion + regex engine
├── phase3/  spec.md + ui.md        → smart merchant/UPI mapping + learned categorization
├── phase4/  spec.md + ui.md        → full real-time automation (4 sources, permissions)
├── phase5/  spec.md + ui.md        → LLM parsing fallback (local-first, opt-in API)
└── phase6/  spec.md                → cloud sync & external DB (basics; expand later)
```

## How the docs relate

- **`phase1/ui.md` is the design foundation.** Tokens (color, type, spacing) and
  the shared component inventory are defined there once. Every later `ui.md`
  **inherits** them and adds only what's new — no token is redefined downstream.
- **`features/review-popup/spec.md` is the canonical popup design.** Phases 2, 3,
  and 5 each describe their *delta* to the same popup (empty category → route
  pre-fill → AI suggestion); the component is built once in Phase 2.
- **`features/ingestion-architecture.md` is the pipeline contract.** Phase 2 ships
  pull sources; Phase 4 fills the real-time push stubs. Parsing/confidence/review
  are identical across both.
- **Cross-cutting docs** (`onboarding`, `backup-restore`, `build-release`) aren't
  tied to one phase. Onboarding + build-release are relevant from Phase 1;
  backup-restore is the data-safety net until Phase 6 cloud sync lands.

## Reading Guide

| Phase | spec.md (build + logic) | ui.md (look + interaction) |
| :--- | :--- | :--- |
| **1 — Manual ledger** | schema (5 tables), DAO surface, CSV export, build order | design system, 4 screens, component inventory, a11y |
| **2 — SMS ingestion** | platform reality, staging→pipeline, regex, dedup, learning | review popup (empty-cat), pending banner, AUTO mark, automation settings |
| **3 — Smart mapping** | UPI-ID key, classification, normalization, 6-level match, learning loop | route pre-fill, "Remember merchant?", Merchant Map, rule tester, People |
| **4 — Real-time** | 4 source impls, reliability layers, battery/OEM, background fetch | staged permission flow, status panel, iOS Shortcuts guide, Test setup |
| **5 — LLM fallback** | trigger, extraction prompt, model chain, confidence caps, caching | LLM settings, model download, privacy gate, AI badge, Test LLM |
| **6 — Cloud sync** | Supabase, auth, conflict resolution (basics, to expand) | *(deferred until Phase 6 is expanded)* |

**Suggested first read for a new contributor:** `phase1/spec.md` →
`phase1/ui.md` → `features/review-popup/spec.md` → then each later phase's
`spec.md`/`ui.md` pair in order.

## Key Decisions (confirmed or flagged)

| Decision | Status | Notes |
| :--- | :--- | :--- |
| Phase 1: Expo Router vs. React Navigation | ✅ Decide at scaffold | Expo Router if default template; React Navigation if blank |
| Phase 1: Currency = INR ₹ | ✅ Locked | Indian grouping, 2 dp, ₹ prefix |
| Phase 2: Primary SMS source | ⏳ Pending | SMS receiver vs. Notifications vs. both |
| Phase 2: Distribution model | ⏳ Pending | Sideload/personal (avoids SMS Play policy)? |
| Phase 2: Banks/UPI apps to support | ⏳ Pending | Defines initial rule set + golden corpus |
| Phase 5: Default local model | ⏳ Pending | Llama 3.2 1B via ExecuTorch (assumed) |
| Phase 6: Sync scope + encryption | ⏳ Deferred | Revisit when Phase 6 is expanded |
| Target platform | ✅ Android-first | iOS planned for a later milestone (needs Apple Developer account + App Group id when it starts) |
| Bundle id | ✅ `com.aitreya.ledger` | Locked before first build; keep identical on iOS later; rename = backup + restore into renamed app |
| App lock + at-rest DB encryption | ⏭️ Deferred (your call) | Skipped for now; backup-file encryption partly compensates |

## Next Steps

1. **Scaffold Expo app** with TypeScript and chosen router.
2. **Answer pending Phase 1 decisions** above — needed before DB foundation.
3. **Build Phase 1 data layer** (DB + DAO), then **Phase 1 UI** (theme + screens).
4. **Ship Phase 1** (manual entry + CSV export).
5. **De-risk Phase 2 native layer** (EAS dev build + SMS broadcast receiver).
6. **Build Phase 2 → 3 → 4 → 5** in order, each spec.md + ui.md as the guide.

---

> **Doc hygiene note:** `phase2/spec.md`, `phase3/spec.md`, `phase4/spec.md`, and
> `phase5/spec.md` currently contain mojibake (e.g. `â€"`, `â†'`, `âœ…`) from an
> earlier bulk find-replace that wrote UTF-8 with a BOM. The `ui.md` files and
> `features/` docs are clean. Worth a one-pass fix — re-save those four spec files
> as UTF-8 **without BOM**. (See the chat for the exact PowerShell incantation.)
