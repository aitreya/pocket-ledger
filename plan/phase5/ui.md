# Offline Ledger — Phase 5 UI/UX Spec

> Companion to `phase5/spec.md` and `plan/features/review-popup/spec.md`.
> Phase 5 adds an **LLM fallback** that parses the messages regex couldn't, and
> suggests a category when no route exists. Its UI surfaces are: a Settings
> control panel for models/keys/thresholds, a model-download experience, a
> transparency badge on AI-parsed transactions, and a "Test LLM" tool.
>
> Inherits tokens/components from Phase 1–4. Adds only what's new.
>
> **North-star UX metric (Phase 5):** the messages that used to land as blank,
> uncategorized cards now arrive **pre-filled with a suggested category** — and
> the user always *knows* it was AI-suggested, with one tap to see why.
>
> **Privacy is a UI requirement, not just a backend one:** local-first must be
> visible, and the one path that sends data off-device must be impossible to
> enable by accident.

---

## 1. What's New in the UI (at a glance)

| Surface | Type | Where |
| :--- | :--- | :--- |
| **LLM Parsing section** | settings group | Settings → below Automation |
| **Local model card** | download/status card | LLM section |
| **Device AI row** | status row | LLM section (Gemini Nano, etc.) |
| **API fallback block** | toggle + provider + key | LLM section |
| **Privacy warning** | blocking dialog | first API enable |
| **Threshold controls** | sliders/segmented | LLM section |
| **Test LLM tool** | paste → extract → result | LLM section |
| **`✦ AI-parsed` badge** | card/row marker | Review Popup + Ledger |
| **Model nudge toast** | one-time prompt | after first un-parseable message |

---

## 2. New Design Tokens (additive)

### 2.1 AI accent

| Token | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `ai` | `#9333EA` (purple) | `#C084FC` | `✦ AI-parsed` badge, AI accents |
| `aiSurface` | `#F5F0FF` | `#24203A` | subtle background behind AI fields |

> `ai` purple is distinct from Phase 3's `clsPersonal` purple in usage context —
> `ai` only ever marks the **`✦` badge** and AI-suggestion affordances. It never
> colors an amount or a category dot.

### 2.2 New iconography

- `✦` AI-parsed · `⬇` download · `🗑` delete model · `🔑` API key
- `⚠` off-device warning · `🧪` test LLM · `📶` Wi-Fi-only gate

---

## 3. New Components (additive)

| Component | Notes |
| :--- | :--- |
| `LlmSettingsSection` | the whole Phase 5 settings group |
| `LocalModelCard` | model status + download/progress/delete (state machine) |
| `DeviceAiRow` | on-device platform AI status (Gemini Nano / Apple) |
| `ApiFallbackBlock` | toggle + `ProviderSelector` + `ApiKeyInput` + warning |
| `ProviderSelector` | dropdown of Groq/Anthropic/OpenAI/Gemini |
| `ApiKeyInput` | masked secure-entry field (writes to expo-secure-store) |
| `PrivacyWarningDialog` | blocking, read-before-enable consent dialog |
| `ThresholdControl` | trigger + auto-commit threshold pickers |
| `TestLlmTool` | paste SMS → run → show parsed JSON + which fields are LLM |
| `AiParsedBadge` | `✦ AI-parsed` chip, tap → model name + field provenance |
| `ModelNudgeToast` | one-time "download the model to parse these" prompt |

---

## 4. Review Popup & Ledger — Phase 5 variant

The component is unchanged. Phase 5's contributions are **richer pre-fill** and a
**transparency badge** (review-popup spec §2 table, row "AI badge"):

```
┌─────────────────────────────────────────┐
│  ⏳ Pending · 1 of 3        ━░░░░░░░░░   │
├─────────────────────────────────────────┤
│  −₹1,450             ✦ AI-parsed  ◎ AUTO │  ← AiParsedBadge (ai purple) + source
│  Dr. Mehta Clinic · Today 11:20 AM       │  ← merchant LLM-filled (regex missed it)
│                                          │
│  Category   ● Health ▾        ✦ suggested│  ← LLM suggestion (no route existed)
│  Tags       + add                        │
│  Note       Add a note…                  │
│  ───────────────────────────────────── │
│  AD-AXISBK: "INR 1450 spent at DR MEHTA…"›│
├─────────────────────────────────────────┤
│       [ ✎ Edit ]        [ ✓ Confirm ]    │
└─────────────────────────────────────────┘
```

Phase 5 deltas:
- **`✦ AI-parsed` badge** appears on any card where the LLM contributed a field.
  Tapping it opens a small provenance popover: *"Parsed by Llama 3.2 (on-device).
  AI filled: merchant, category."* — transparency + debuggability (spec §9).
- **`✦ suggested`** marks an LLM-suggested category specifically (distinct from
  Phase 3's `✓ route` marker). The two never both appear — a route always wins
  (spec §12); if a route matched, the category shows `✓ route`, not `✦ suggested`.
- **Suggestion confidence shapes pre-fill, not commit.** A "high"-confidence LLM
  category is pre-filled normally; a "low" one is treated as no suggestion (empty
  category, pulses) so the user isn't nudged toward a weak guess.
- **Ledger:** committed AI-parsed rows keep a tiny `✦` before the amount (like the
  `◎ AUTO` mark) so provenance survives into history. Tap-through still shows the
  raw SMS + model in the edit modal.

---

## 5. Screen-by-Screen

### 5.1 LLM Parsing settings section

The control panel (spec §8). Sits below the Automation section. **Local-first
ordering** is deliberate — on-device options come before the off-device one:

```
┌─────────────────────────────────────────┐
│  LLM PARSING                              │
│  Parse unrecognized messages with AI [⬤ ]│  ← master toggle (off → section collapses)
│                                          │
│  ON-DEVICE (private)                       │  ← grouped + labelled "private"
│  ┌─────────────────────────────────────┐│
│  │ Local model · Llama 3.2 1B           ││  ← LocalModelCard (see §5.2)
│  │ Downloaded ✓ · 712 MB                ││
│  │ Last used 2h ago      [ Delete ]     ││
│  └─────────────────────────────────────┘│
│  Device AI · Gemini Nano    Available ✓  │  ← DeviceAiRow (auto, no download)
│  (used automatically when available)      │
│                                          │
│  OFF-DEVICE (opt-in)                       │  ← visually separated, warning-toned
│  API fallback                       [○ ] │  ← OFF by default; enabling → dialog
│   Provider   [ Groq ▾ ]                   │
│   API key    ••••••••••••     [ Change ]  │
│   ⚠ Messages are sent to Groq's servers   │
│                                          │
│  BEHAVIOR                                  │
│  Run AI when regex confidence below       │
│   [ 0.3 ][ 0.5 ✓][ 0.7 ]                  │  ← ThresholdControl (trigger)
│  Auto-commit AI results                   │
│   [ Always review ✓][0.65][0.70][0.75]    │  ← default: Always review
│                                          │
│  🧪 Test LLM                          ›   │  ← → TestLlmTool
└─────────────────────────────────────────┘
```

- **Grouping carries the privacy message:** "ON-DEVICE (private)" vs "OFF-DEVICE
  (opt-in)" headers do more than the backend ever could to set expectations.
- **Master toggle off → everything collapses** to one explainer line: *"When a
  message can't be read automatically, AI can try. On-device by default."*
- **"Always review" is the default** auto-commit setting and is visually the
  selected, recommended option — consistent with the whole no-silent-write stance
  (the popup remains the gate even for AI results).

### 5.2 Local model card — the download state machine (`LocalModelCard`)

One component, four states (spec §7):

```
NOT DOWNLOADED                  DOWNLOADING
┌──────────────────────────┐   ┌──────────────────────────┐
│ Local model · Llama 3.2 1B│   │ Local model · Llama 3.2 1B│
│ Not downloaded            │   │ Downloading… 312 / 700 MB │
│ 700 MB · 📶 Wi-Fi rec.    │   │ ━━━━━━━░░░░░░  45%         │
│ 1.4 GB free after install │   │ [ Pause ]   [ Cancel ]    │
│ [ Download ]              │   └──────────────────────────┘
└──────────────────────────┘

DOWNLOADED (ready)              ERROR / RESUMABLE
┌──────────────────────────┐   ┌──────────────────────────┐
│ Local model · Llama 3.2 1B│   │ Local model · Llama 3.2 1B│
│ Downloaded ✓ · 712 MB     │   │ Download interrupted      │
│ Last used 2h ago          │   │ 312 MB saved              │
│ [ Delete model ]          │   │ [ Resume ]   [ Start over]│
└──────────────────────────┘   └──────────────────────────┘
```

- **Wi-Fi gate** is the default (toggle to allow cellular); shows **free storage
  before** starting so the user isn't surprised mid-download.
- **Pause/resume** on the download (chunked); **interrupt → resume** keeps partial
  progress. Background-safe where the OS allows.
- **Delete model** reclaims storage with a confirm; falls back to Device AI or API
  (or skip) afterward — never breaks the pipeline.

### 5.3 Device AI row (`DeviceAiRow`)

```
Device AI · Gemini Nano        Available ✓     (Pixel 9)
  (used automatically when available, no download)

— or, when unavailable —

Device AI                      Not on this device
  (your phone doesn't include on-device AI yet)
```

- Purely informational + automatic. Takes priority over the downloaded model
  when available (spec §3.4). No user action — just transparency about what's
  doing the work. Neutral grey when unavailable, never an error.

### 5.4 API fallback + privacy gate

Enabling the API toggle is the **only** action in the whole app that sends
financial data off-device — so it's gated behind a **blocking, must-read**
dialog (`PrivacyWarningDialog`, spec §4):

```
┌─────────────────────────────────────────┐
│  ⚠  API mode sends SMS text off-device   │
│                                          │
│  Your bank messages contain sensitive    │
│  financial information. With API mode on, │
│  unrecognized messages are sent to the    │
│  provider you configure.                  │
│                                          │
│  • Your API key is stored on-device only  │
│  • Nothing passes through our servers     │
│  • On-device models are tried first       │
│  • Turn off any time                      │
│                                          │
│  [ Cancel ]        [ I understand, enable ]│  ← confirm disabled until scrolled
└─────────────────────────────────────────┘
```

- The confirm button is **disabled until the user has scrolled the warning** (or
  a brief enforced beat) — consent must be deliberate, not a reflex tap.
- On enable → reveal `ProviderSelector` + `ApiKeyInput`. The key field is masked,
  writes to **`expo-secure-store`** (never SQLite/AsyncStorage), and shows only
  `••••••` + last 4 after save.
- A persistent `⚠` line under the provider keeps the off-device fact visible —
  not hidden after the one-time dialog.
- **Disabling** API mode is one tap, no friction (easy to leave, deliberate to
  enter).

### 5.5 Test LLM tool (`TestLlmTool`)

Lets the user (and the developer) sanity-check extraction (spec §8):

```
┌─────────────────────────────────────────┐
│  ‹  Test LLM                              │
│  Paste a bank SMS to see what the AI      │
│  extracts. Nothing is saved.              │
│                                          │
│  ┌─────────────────────────────────────┐│
│  │ INR 1450 spent at DR MEHTA CLINIC…  ││  ← paste field
│  └─────────────────────────────────────┘│
│  Backend: Llama 3.2 (on-device)          │  ← which backend will run
│  [ Run extraction ]                       │
│  ───────────────────────────────────── │
│  Result (1.8s)                            │
│   amount      1450        ✦ AI            │  ← per-field provenance (regex vs AI)
│   type        DEBIT       regex           │
│   merchant    Dr Mehta Clinic  ✦ AI       │
│   category    Health (high) ✦ AI          │
│   refId       —                           │
└─────────────────────────────────────────┘
```

- Shows **per-field provenance** (regex vs `✦ AI`) and timing — makes the merge
  logic (regex wins, LLM fills gaps) legible and builds trust.
- "Backend" line reflects the live selection chain (Gemini Nano → ExecuTorch →
  API → none), so the user sees exactly what would run on a real message.

### 5.6 Model nudge toast (`ModelNudgeToast`)

If the LLM is enabled but **no model is downloaded** and messages start failing,
a one-time, dismissible nudge (spec §7) — never a hard interruption:

```
┌─────────────────────────────────────────┐
│  3 messages couldn't be read.            │
│  Download the local model to parse them?  │
│  [ Not now ]            [ Download ]  ✕   │
└─────────────────────────────────────────┘
```

Shown **once**, then suppressed (re-surfaceable from the LLM settings section).
Until then those messages still appear as normal incomplete cards — nothing is
lost, the LLM is purely additive.

---

## 6. States Matrix (new surfaces)

| Surface | Loading | Empty / Initial | Error | Special |
| :--- | :--- | :--- | :--- | :--- |
| LLM section | — | master-off explainer | — | local-first ordering |
| LocalModelCard | progress bar | "Not downloaded" | interrupted → Resume | Wi-Fi gate, low-storage block |
| DeviceAiRow | availability check | "Not on this device" | — | auto-priority note |
| API block | — | toggle off (collapsed) | invalid-key toast on first call | masked key, last-4 only |
| PrivacyWarningDialog | — | n/a | — | confirm gated on scroll/beat |
| ThresholdControl | — | defaults selected | — | "Always review" recommended |
| TestLlmTool | spinner + elapsed | "paste an SMS" | extraction-failed message | per-field provenance |
| AiParsedBadge | — | absent (no LLM use) | — | tap → model + fields popover |
| ModelNudgeToast | — | hidden (model present) | — | one-time, then suppressed |

---

## 7. Accessibility & Polish (Phase 5 additions)

- [ ] `✦ AI-parsed` conveys meaning in **text**, not the star/color alone
      (`accessibilityLabel`: "AI-parsed, tap for details").
- [ ] Privacy dialog is fully screen-reader navigable; the gated confirm
      announces *why* it's disabled ("scroll to read before enabling").
- [ ] `ApiKeyInput` uses secure text entry; never logs or announces the key;
      paste supported for long keys.
- [ ] Download progress announced at intervals (not every byte) via live region;
      Wi-Fi/storage gates explained in text.
- [ ] Threshold controls are labelled with current value and effect, operable
      without fine pointer precision.
- [ ] Test-LLM result table is readable as rows (field, value, source) by screen
      readers, not just visually aligned.
- [ ] `ai` purple meets contrast against `aiSurface` and both backgrounds.
- [ ] Model nudge toast is dismissible and never steals focus.

---

## 8. Build Order for the Phase 5 UI Layer

1. **`AiParsedBadge`** + per-field provenance plumbing into `ReviewCard`
   (the user-visible payoff; pairs with the spec's pipeline hook).
2. **`LlmSettingsSection` shell** + master toggle + local-first grouping.
3. **`LocalModelCard` state machine** — download / progress / resume / delete,
   Wi-Fi + storage gates.
4. **`DeviceAiRow`** + backend-selection display (the priority chain).
5. **`ThresholdControl`** (trigger + auto-commit, "Always review" default).
6. **`TestLlmTool`** — paste → run → provenance result.
7. **`PrivacyWarningDialog`** (scroll-gated) → `ApiFallbackBlock` →
   `ProviderSelector` + secure `ApiKeyInput`.
8. **`ModelNudgeToast`** one-time prompt.
9. **Ledger `✦` provenance mark** + edit-modal model line.
10. **States + a11y + contrast pass**; verify API mode cannot enable without the
    dialog, and key never leaves secure storage.

---

### Open UI decisions (quick to answer)
1. **AI badge in Ledger history:** keep the `✦` mark on committed rows forever
   (provenance, recommended) vs. only in the review card (cleaner history)?
2. **Privacy-dialog gate:** scroll-to-enable (shown) vs. a typed confirmation
   ("type ENABLE") for the off-device step? (Scroll is enough for a personal app.)
3. **Threshold visibility:** expose trigger + auto-commit sliders to all users, or
   tuck them behind an "Advanced" disclosure to keep the section calm? (Recommend
   Advanced disclosure — defaults are good for most.)
