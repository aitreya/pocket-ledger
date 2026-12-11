# Offline Ledger — Phase 4 UI/UX Spec

> Companion to `phase4/spec.md`. Phase 4 adds **real-time delivery** and the
> permission/onboarding UI that makes it work across Android OEMs and iOS
> Shortcuts. The transaction-review UI is unchanged — Phase 4 is about getting
> messages *into* the pipeline faster and the UX of granting the access to do so.
>
> Inherits tokens/components from Phase 1–3. Adds only what's new.
>
> **North-star UX metric (Phase 4):** a transaction happens → its review card is
> waiting **before the user even opens the app**, and first-time setup of the
> required permissions takes **under 2 minutes** with zero dead ends.

---

## 1. What's New in the UI (at a glance)

| Surface | Platform | Type |
| :--- | :--- | :--- |
| **Automation setup flow** | both | staged multi-step sheet |
| **Permission status rows** | both | live status list in Settings |
| **Notification-packages editor** | Android | settings sub-screen |
| **OEM battery guide** | Android | device-tailored card |
| **iOS Shortcuts guide** | iOS | step-by-step screen |
| **"Test my setup"** | iOS | verification flow w/ polling |
| **Paste & Parse** | both | button in Add modal |
| **Clipboard banner** | both | foreground suggestion strip |
| **Live arrival feedback** | both | real-time badge/toast |

> Phase 4 turns the Phase 2 "automation is on/off" toggle into a **multi-source,
> multi-permission control panel**. The design challenge is making 3–4
> system-level grants feel like a guided setup, not a permission gauntlet.

---

## 2. New Design Tokens (additive)

### 2.1 Status & live indicators

| Token | Value | Use |
| :--- | :--- | :--- |
| `live` | reuse `credit` (green) + pulse | "real-time active" dot |
| `statusOn` | `credit` | granted / enabled |
| `statusOff` | `textMuted` | not set up (neutral, not alarming) |
| `statusAction` | `warning` | needs a tap to fix |
| `statusBlocked` | `debit` | hard-denied, needs system settings |

> **Tone rule:** "not set up" is **neutral grey** (`statusOff`), never red. Red
> (`statusBlocked`) is reserved for a permission the user actively denied that now
> requires a trip to system settings. Optional steps that are skipped must never
> look like errors.

### 2.2 New iconography

- live dot `🟢`(pulsing) · step numbers `①②③④⑤⑥` · screenshot frame `▣`
- `📋` paste & parse · `🔋` battery · `⤴` deep-link to system settings

---

## 3. New Components (additive)

| Component | Notes |
| :--- | :--- |
| `AutomationSetupSheet` | the staged, resumable permission flow |
| `SetupStepCard` | one step: title, why-line, action button, status |
| `PermissionStatusRow` | label + status pill + re-grant deep-link (extends Phase 2 `PermissionRow`) |
| `OemGuideCard` | manufacturer-detected battery instructions |
| `NotificationPackageRow` | app row with icon, label, enable toggle |
| `ShortcutsGuideScreen` | iOS numbered walkthrough with screenshots |
| `TestSetupButton` | "Test my setup" → polling spinner → ✓/✗ result |
| `PasteParseButton` | inline action in the Add modal |
| `ClipboardBanner` | foreground "looks like a transaction — parse it?" strip |
| `LiveDot` | pulsing real-time indicator (Settings + optional header) |

---

## 4. Screen-by-Screen

### 4.1 Automation setup flow (`AutomationSetupSheet`)

The defining Phase 4 surface. Triggered by an **"Enable real-time automation"**
card in Settings (a card, not a popup — spec §5). Steps are **contextual,
sequential, skippable, and resumable** — the sheet remembers where you left off.

```
┌─────────────────────────────────────────┐
│  Set up real-time capture        ✕       │
│  ●━━━━━○────○────○   Step 1 of 4          │  ← progress dots
├─────────────────────────────────────────┤
│  ①  Real-time SMS                         │
│      Get transactions the moment they     │  ← the WHY, one line
│      happen — even with the app closed.   │
│                                          │
│      [ Allow SMS access ]                 │  ← fires runtime dialog
│      Status: Granted ✓                    │
│                                          │
│      [ Skip for now ]      [ Next → ]    │
└─────────────────────────────────────────┘
```

The four steps (each its own `SetupStepCard`):

| # | Step | Platform | Action | Grant type |
| :-- | :-- | :-- | :-- | :-- |
| ① | Real-time SMS | Android | `RECEIVE_SMS` | runtime dialog |
| ② | UPI notifications | Android | Notification Access | deep-link to system |
| ③ | Battery (don't sleep) | Android | battery exemption | deep-link, optional |
| ④ | iOS Shortcuts | iOS | guided walkthrough | §4.4 |

- **Each step states its benefit before asking.** No raw permission name without
  a "so that…" line.
- **Deep-link steps** (②③) can't be granted in-app — the button opens the exact
  system page, and on return the status row **re-checks automatically** (on
  `AppState` active) and advances if granted.
- **Optional steps are clearly optional.** ③ (battery) shows "Recommended, not
  required" and skipping it leaves a neutral grey status, never red.
- **Resumable:** closing mid-flow leaves the Settings card reading "Setup 2 of 4
  — Resume ›". No restart-from-scratch.

### 4.2 Real-time automation settings (status panel)

After setup, Settings → Automation shows a **live status panel** (spec §5):

```
┌─────────────────────────────────────────┐
│  AUTOMATION                  🟢 Live      │  ← LiveDot when ≥1 real-time source on
│  Enable auto-ingestion              [⬤ ] │
│                                          │
│  REAL-TIME SOURCES                        │
│  SMS (real-time)            Enabled  ✓    │  ← PermissionStatusRow (statusOn)
│  UPI notifications          Not granted → │  ← statusAction, tap → system settings
│  Battery optimization       Unrestricted ✓│
│  Background refresh         Enabled  ✓     │
│                                          │
│  Notification apps          8 enabled  ›  │  ← → packages editor
│                                          │
│  ‹iOS only›                               │
│  Shortcut status            Not set up →  │  ← → ShortcutsGuideScreen
│                                          │
│  …Phase 2/3 rows (routes, rules, ignored)│
└─────────────────────────────────────────┘
```

- **Each source is independently visible** so the user can diagnose "why didn't
  this transaction show up?" at a glance — exactly which channel is off.
- **`LiveDot`** in the section header pulses green when at least one real-time
  source is active; otherwise the section reads "Catch-up only" (Phase 2 on-open
  read still works — never imply the app is broken without real-time).
- Tapping any **`→` (statusAction)** row deep-links to the relevant system page;
  tapping a **green** row shows a "what this does / turn off" detail sheet.

### 4.3 Notification-packages editor (Android)

```
┌─────────────────────────────────────────┐
│  ‹  Notification apps          + Add      │
│  Ledger reads payment notifications from  │
│  these apps. Toggle off any you don't     │
│  want scanned.                            │
│                                          │
│  ▣ Google Pay                       [⬤ ] │  ← NotificationPackageRow (app icon)
│  ▣ PhonePe                          [⬤ ] │
│  ▣ Paytm                            [⬤ ] │
│  ▣ CRED                             [⬤ ] │
│  ▣ HDFC Mobile                      [⬤ ] │
│  + Add an app…                            │  ← picks from installed apps list
└─────────────────────────────────────────┘
```

- Seeded from the known-package list (spec §2.2); user can disable any or add
  others (picker shows installed apps with notification activity).
- A note warns that **notification text is often truncated** — such captures may
  land incomplete in the Review Popup and need an edit. Sets expectation so a
  truncated card doesn't read as a bug.

### 4.4 iOS Shortcuts guide (`ShortcutsGuideScreen`)

> ⏳ **Deferred — Android ships first.** iOS support is **planned for a later
> milestone** (see `features/build-release.md §0`). §4.4–§4.5 are the iOS plan,
> not dead reference — just not part of the current Android-first build.

The App Intent is invisible once set up, so the guide is essential (spec §6). A
numbered, screenshot-led walkthrough — **not** a wall of text:

```
┌─────────────────────────────────────────┐
│  ‹  Set up Shortcuts                      │
│  Two minutes, one time. After this,       │
│  transactions arrive automatically.       │
│                                          │
│  ①  Open the Shortcuts app          ▣    │  ← each step = SetupStepCard + screenshot
│  ②  Automation → New → Message      ▣    │
│      Leave "From" empty (catches all)     │
│  ③  Add action "Save to Ledger"     ▣    │
│      text: Shortcut Input · sender: Sender│
│  ④  Turn OFF "Ask Before Running"   ▣    │
│  ⑤  Done — test it below                  │
│                                          │
│  [ Open Shortcuts → ]                     │  ← deep-link to the Shortcuts app
│  ───────────────────────────────────── │
│  [ 🧪 Test my setup ]                     │  ← TestSetupButton (§4.5)
└─────────────────────────────────────────┘
```

- **Screenshots/animations are first-class**, not optional — each step shows the
  exact iOS screen and which control to tap. Inline images, bundled as assets.
- Frames the "Leave From empty" choice (the key to surviving bank sender-ID
  rotation) with a one-line *why* so the user doesn't "helpfully" add a sender.
- The "Open Shortcuts →" button deep-links directly into the Shortcuts app.

### 4.5 "Test my setup" verification (`TestSetupButton`)

Closes the loop so the user *knows* it works (spec §6):

```
Tap [ 🧪 Test my setup ]
  → sheet: "1. We copied a sample message. 2. Run your shortcut now."
  → spinner: "Listening for the shortcut… (28s)"   ← polls App Group queue 30s
  → ✓ "Working! Your shortcut reached Ledger."      (statusOn)
     ✗ "Nothing received — re-check step ④."         (statusAction + jump to step)
```

- Puts a sample financial string on the clipboard, tells the user to run the
  shortcut, then **polls the App Group queue for 30s** and reports a clear ✓/✗.
- On failure, links straight back to the most likely culprit step. No vague
  "something went wrong."

### 4.6 Paste & Parse (Add modal, both platforms)

A manual escape hatch when automation missed something (spec §2.4):

```
Add / Edit Transaction header gains:
│  ✕            Add        📋 Paste   Save │  ← Paste & Parse action
```

- Tapping **📋 Paste** runs whatever's on the clipboard through the full pipeline
  and **pre-fills the Add modal** with the parsed result (amount, type, merchant,
  category if a route matches). The user reviews and saves — same trust model.
- If the clipboard isn't financial, a gentle inline note: *"That doesn't look
  like a transaction."* — no error state.

### 4.7 Clipboard suggestion banner (`ClipboardBanner`)

On foreground, if the clipboard looks financial, a dismissible strip appears
(iOS especially, where it's a key capture path):

```
┌─────────────────────────────────────────┐
│  📋 Looks like a transaction — parse it? ✕│  ← tap → Paste & Parse pre-fill
└─────────────────────────────────────────┘
```

- Respects the OS clipboard-access disclosure (iOS shows its own paste banner;
  don't read silently — act on explicit tap).
- Auto-hides after a few seconds or on dismiss; never nags twice for the same
  clipboard content.

### 4.8 Live arrival feedback

When a real-time source fires **while the app is foregrounded**:

- The **pending badge animates** (count ticks up with a subtle bounce) so the
  user sees capture happening live.
- A **non-intrusive toast** *"New transaction captured"* with a "Review →"
  action that opens the popup. Never auto-interrupts a mid-action flow (same
  rule as the popup mount — defer if the user is mid-typing).

---

## 5. Android Battery / OEM Guide (`OemGuideCard`)

The reliability wildcard (spec §4). Detect `Device.manufacturer` and show a
**device-specific** card — generic instructions fail on MIUI/ColorOS/etc.:

```
┌─────────────────────────────────────────┐
│  🔋 Keep capture alive on your Xiaomi     │  ← title names the actual brand
│  Some phones stop background apps to save │
│  battery. To capture transactions while   │
│  Ledger is closed:                        │
│                                          │
│  Settings → Apps → Manage Apps → Ledger   │  ← exact path for THIS OEM
│  → Battery saver → No restrictions        │
│                                          │
│  [ Open battery settings → ]              │  ← deep-link where possible
│  [ Looks good ]                           │  ← user-confirms done
└─────────────────────────────────────────┘
```

- Branch copy/paths per manufacturer (Xiaomi, Samsung, OnePlus, Oppo/Vivo);
  fall back to a generic card for unknown OEMs.
- Always pair with the **graceful-degradation message**: even if the user skips
  this, on-open catch-up (Phase 2) still captures everything eventually — the
  card sells *speed*, not *function*. Never scare.

---

## 6. Platform Split Summary

| Surface | Android | iOS |
| :--- | :--- | :--- |
| Setup flow steps | ①②③ (SMS, notifs, battery) | ④ (Shortcuts) |
| Status panel rows | SMS, notifs, battery, bg refresh, notif-apps | Shortcut status |
| Battery/OEM card | ✅ | — |
| Notification-packages editor | ✅ | — |
| Shortcuts guide + Test setup | — | ✅ |
| Paste & Parse / Clipboard banner | ✅ | ✅ (primary capture aid) |
| Live arrival feedback | ✅ | ✅ (when shortcut fires) |

The status panel renders **only the rows that apply** to the current platform —
no greyed-out cross-platform rows.

---

## 7. States Matrix (new surfaces)

| Surface | Loading | Empty / Initial | Error / Denied | Special |
| :--- | :--- | :--- | :--- | :--- |
| Setup flow | — | "Step 1 of 4" | denied → re-grant deep-link, stay on step | resume mid-flow |
| Status panel | re-check spinner on focus | "Catch-up only" (no real-time) | blocked row red + deep-link | LiveDot pulsing |
| Packages editor | skeleton rows | seed list always present | add-app picker empty | truncation note |
| Shortcuts guide | image placeholders | step 1 | "Open Shortcuts" fails → manual instructions | — |
| Test my setup | polling spinner (30s) | "run your shortcut now" | ✗ + jump-to-step | timeout = treated as ✗ |
| OEM guide | — | shown if OEM aggressive | unknown OEM → generic card | "Looks good" dismiss |
| Clipboard banner | — | hidden when not financial | — | dedupe same content |

---

## 8. Accessibility & Polish (Phase 4 additions)

- [ ] `LiveDot` pulse respects reduce-motion (static dot + "Live" text label).
- [ ] Every status pill states its state in **text** ("Granted", "Not set up"),
      never color alone; `accessibilityValue` on each `PermissionStatusRow`.
- [ ] Setup-flow progress announced ("Step 2 of 4") on each advance.
- [ ] Shortcuts-guide screenshots have descriptive `alt`/`accessibilityLabel`
      (the steps must be followable by a screen-reader user without the images).
- [ ] "Test my setup" result announced via live region (✓/✗ + next action).
- [ ] Deep-link buttons say where they go ("Opens iOS Settings").
- [ ] Optional steps are not announced as required; skipping reads as success.
- [ ] Live arrival toast is non-interrupting and dismissible; never steals focus.

---

## 9. Build Order for the Phase 4 UI Layer

1. **`PermissionStatusRow` + status panel** — make current permission state
   visible first (even before new grants), so everything else has a home.
2. **`AutomationSetupSheet`** + `SetupStepCard` — the staged flow shell with
   progress, skip, resume.
3. **Android steps** — wire ① runtime SMS, ② notification-access deep-link +
   auto re-check on return.
4. **`OemGuideCard`** + battery step ③ (right after notifications — it gates
   listener reliability).
5. **Notification-packages editor.**
6. **iOS `ShortcutsGuideScreen`** with bundled screenshots.
7. **`TestSetupButton`** polling flow (the iOS trust-builder).
8. **`PasteParseButton`** in Add modal + **`ClipboardBanner`**.
9. **Live arrival feedback** (badge animation + toast).
10. **States + a11y + reduce-motion**, then end-to-end "deny everything / grant
    one / kill app" UX verification.

---

### Open UI decisions (quick to answer)
1. **LiveDot in the app header** (always-visible reassurance) vs. **Settings
   only** (less chrome)? Recommend Settings only + the live arrival toast.
2. **Clipboard banner aggressiveness:** show on every financial clipboard, or
   only when automation is off / not yet set up? (Recommend the latter — avoids
   nagging users who already have real-time.)
3. **Battery step placement:** inside the main setup flow (shown) vs. a separate
   "improve reliability" nudge after the first missed-while-closed capture?
