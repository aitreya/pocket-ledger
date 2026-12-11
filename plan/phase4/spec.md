# Offline Ledger — Phase 4: Full Real-Time Automation

> Phase 4 completes the ingestion story. Phase 2 reads messages on app open
> (pull, simple). Phase 4 adds real-time push delivery so transactions arrive
> the moment they happen — without the user ever opening the app.
>
> **The pipeline doesn't change.** Phase 4 is purely additive: four new source
> implementations fill in the stubs defined in `plan/features/ingestion-architecture.md`.
> Everything downstream (parsing, confidence, categorization, review queue) is identical.

---

## 0. What Phase 4 Adds Over Phase 2

| Concern | Phase 2 | Phase 4 |
| :--- | :--- | :--- |
| Android SMS | Read new on app open | + Real-time BroadcastReceiver |
| Android UPI notifications | Not supported | + NotificationListenerService |
| iOS ingestion | Clipboard on open | + App Intent (Shortcuts, silent) |
| iOS clipboard | On open, passive | + Explicit "Paste & Parse" button |
| Background processing | None | expo-task-manager periodic catch-up |
| Latency | Next app open | Seconds after transaction |
| Phase 2 pull sources | Active | Still active (reliability safety net) |

Phase 2's `SmsOnOpenSource` stays alive in Phase 4. It becomes the **reliability
catch-up layer** — anything the real-time sources miss (Doze, killed processes,
manufacturer battery killers) gets caught the next time the app opens. You always
have at least one reliable path.

---

## 1. Reliability Model (the most important design decision)

Real-time delivery on mobile is best-effort. Build three layers so nothing slips through:

```
Layer 1 — Real-time push (Phase 4 new)
  Android: BroadcastReceiver fires on SMS_RECEIVED (works even in Doze)
  Android: NotificationListenerService fires on notification post
  iOS:     App Intent called by Shortcuts automation

Layer 2 — On-open catch-up (Phase 2, stays active forever)
  SmsOnOpenSource reads all SMS since lastReadAt on every foreground
  Catches anything Layer 1 missed (process killed, manufacturer OOM killer, etc.)

Layer 3 — Background fetch (Phase 4 new)
  expo-task-manager periodic task every ~15 min (when iOS/Android allows)
  Drains NEW raw_messages + re-runs SmsOnOpenSource equivalent
  Not reliable for timing but ensures eventual processing
```

Dedup (hash + ±90s tx window) means all three layers can overlap safely —
the same message processed by multiple layers produces exactly one transaction.

---

## 2. Source Implementations

### 2.1 AndroidSmsReceiverSource

**What it does:** OS delivers SMS directly to a native `BroadcastReceiver` the
moment it arrives. Works even when the app is killed.

**Native side (Java/Kotlin, ~40 lines via config plugin):**
```
SmsReceiver extends BroadcastReceiver
  onReceive(context, intent):
    extract address, body, date from intent extras
    write RawMessage to SQLite via native DAO (no JS required)
    if app is in foreground: emit RN DeviceEventEmitter event
```

**JS side:**
```ts
// src/ingestion/sources/androidSmsReceiver.ts
export class AndroidSmsReceiverSource implements MessageSource {
  id: SourceId = 'android-sms-receiver'
  platform = 'android' as const

  // On-open catch-up: drain anything the receiver wrote to DB while app was killed
  async fetch(): Promise<RawMessage[]> {
    return rawMessagesDAO.getUnprocessedFromReceiver()
    // These are already in DB (written natively) — just need to hit the pipeline
  }

  // Real-time: listen for events while app is foregrounded
  subscribe(onMessage: (msg: RawMessage) => void): () => void {
    const sub = DeviceEventEmitter.addListener('onSmsReceived', onMessage)
    return () => sub.remove()
  }
}
```

**Key detail — two processing paths:**
- App **foregrounded:** native receiver fires → emits JS event → `subscribe()`
  callback → `processBatch` immediately (real-time, user sees review badge appear).
- App **killed/backgrounded:** native receiver fires → writes to SQLite natively →
  next foreground, `fetch()` drains those rows → `processBatch` (catch-up).

**Manifest additions (via config plugin):**
```xml
<receiver android:name=".SmsReceiver" android:exported="true">
  <intent-filter android:priority="999">
    <action android:name="android.provider.Telephony.SMS_RECEIVED"/>
  </intent-filter>
</receiver>
<uses-permission android:name="android.permission.RECEIVE_SMS"/>
<uses-permission android:name="android.permission.READ_SMS"/>
```

**Doze mode:** `SMS_RECEIVED` is a high-priority implicit broadcast — Android
exempts it from Doze. The receiver fires even with screen off. ✅

---

### 2.2 AndroidNotificationSource

**What it does:** Reads notifications posted by UPI apps (GPay, PhonePe, Paytm,
Cred, bank apps) and payment SMS apps. Catches transactions that arrive as app
notifications rather than raw SMS.

**Why it matters:** Many banks now push via their app, not SMS. Paytm, PhonePe,
GPay confirm payments via notifications. Without this source those are invisible.

**Native side:**
```
LedgerNotificationListener extends NotificationListenerService
  onNotificationPosted(sbn):
    if sbn.packageName in KNOWN_PACKAGES:
      extract title + text from notification extras
      write to SQLite (source = NOTIFICATION)
      emit JS event if app foregrounded
```

**Known package list (seed, user-configurable):**
```
com.google.android.apps.nbu.paisa.user  → Google Pay
net.one97.paytm                         → Paytm
com.phonepe.app                         → PhonePe
com.dreamplug.androidapp                → CRED
com.hdfcbank.mobilebanking              → HDFC Mobile
com.csam.icici.bank.imobile             → ICICI iMobile
com.axis.mobile                         → Axis Mobile
com.sbi.SBIFreedomPlus                  → SBI YONO
```

**Notification text is often truncated** (system truncates at ~150 chars).
The parser must handle partial messages gracefully — extract what it can, flag
confidence accordingly. If amount is found but merchant is missing → Review Queue.

**Permission:** `BIND_NOTIFICATION_LISTENER_SERVICE` — cannot be granted via
runtime dialog. User must go to `Settings → Notifications → Notification Access`
and toggle your app. Phase 4 UX provides a deep-link button that opens this
settings page directly.

**JS side:** identical pattern to `AndroidSmsReceiverSource` — `fetch()` for
catch-up, `subscribe()` for real-time.

---

### 2.3 IosAppIntentSource

> ⏳ **Deferred — Android ships first.** iOS support is **planned for a later
> milestone** (see `features/build-release.md §0`). This is the iOS plan, not dead
> reference — just not part of the current Android-first build.

**What it does:** Exposes a custom Shortcuts action "Save to Ledger" that runs
silently without opening the app. Called by a user's one-time Shortcuts
automation on every incoming message.

**Native side (Swift, ~60 lines + App Group):**

```swift
// LedgerIntentHandler.swift
import AppIntents

struct SaveToLedgerIntent: AppIntent {
    static var title: LocalizedStringResource = "Save to Ledger"
    static var description = IntentDescription("Silently queue a message for parsing.")

    @Parameter(title: "Message Text")  var messageText: String
    @Parameter(title: "Sender")        var sender: String?

    func perform() async throws -> some IntentResult {
        // Write to App Group shared container (accessible by main app)
        SharedMessageQueue.append(
            body: messageText,
            sender: sender ?? "ios-shortcuts",
            receivedAt: Date().timeIntervalSince1970 * 1000
        )
        return .result()  // No UI, no app launch
    }
}
```

**`SharedMessageQueue`** writes to a JSON file (or small SQLite DB) in the
App Group container (`group.com.aitreya.ledger`), readable by the main app.

**JS side:**

```ts
// src/ingestion/sources/iosAppIntent.ts
export class IosAppIntentSource implements MessageSource {
  id: SourceId = 'ios-app-intent'
  platform = 'ios' as const

  // Drain the App Group queue on every foreground + background fetch
  async fetch(): Promise<RawMessage[]> {
    const queued = await AppGroupBridge.drain()  // reads + clears the shared queue
    return queued.map(item => ({
      id: uuid(),
      source: 'ios-app-intent',
      sender: item.sender,
      body: item.body,
      receivedAt: item.receivedAt,
    }))
  }
}
```

**Shortcuts automation (user sets up once — in-app guide walks them through):**
```
Personal Automation
  Trigger: When I receive a message (from: anyone)
  Actions:
    IF [Shortcut Input] contains "debited" OR "credited"
                                 OR "UPI" OR "₹" OR "Rs." OR "INR" OR "A/c"
      Save to Ledger
        text: [Shortcut Input]
        sender: [Sender Name]
    Otherwise → Stop
  Run: Automatically (no prompt)
```

**Requires:**
- `IntentsExtension` target (config plugin adds it)
- App Group entitlement on both targets
- iOS 16+ (App Intents framework; iOS 15 users fall back to URL scheme or clipboard)

---

### 2.4 ClipboardSource (enhanced from Phase 2)

Phase 2 already ships this. Phase 4 adds one enhancement:

- **"Paste & Parse" button** in the Add Transaction modal — explicit tap to
  parse whatever is on the clipboard. Useful when the Shortcuts automation
  missed something or the user manually copies a message.
- On Android: also appears as a persistent suggestion banner when clipboard
  looks financial (detected on foreground, same as iOS).

No architecture changes — same source, same pipeline.

---

## 3. Background Processing

**`expo-task-manager` + `expo-background-fetch`** for Layer 3 catch-up:

```ts
// src/ingestion/backgroundTask.ts
TaskManager.defineTask('LEDGER_BACKGROUND_SYNC', async () => {
  await ingestionEngine.runPullSources()  // same as on-open
  return BackgroundFetch.BackgroundFetchResult.NewData
})

// Register at app startup:
BackgroundFetch.registerTaskAsync('LEDGER_BACKGROUND_SYNC', {
  minimumInterval: 15 * 60,  // 15 min (OS decides actual frequency)
  stopOnTerminate: false,
  startOnBoot: true,
})
```

**Realistic expectations:**
- iOS: Background App Refresh is heavily throttled by the OS (ML-based scheduler).
  Treat it as "eventually runs" not "runs every 15 min."
- Android: More reliable but OEM battery managers (MIUI, OxygenOS, ColorOS) can
  kill background tasks. Battery optimization exemption helps (see §4).
- **Neither platform guarantees timing.** Layer 3 is a safety net, not a clock.

---

## 4. Android Battery Optimization (the OEM problem)

Standard Android Doze is fine — `SMS_RECEIVED` is exempt. The real problem is
**OEM battery killers** on Xiaomi (MIUI), OnePlus (OxygenOS), Samsung (One UI),
Oppo/Vivo (ColorOS/FuntouchOS). These aggressively kill background services,
often ignoring Android standards.

**Mitigations:**

1. **Battery optimization exemption:** Prompt the user to add the app to the
   "Unrestricted" battery list. Use `expo-intent-launcher` to deep-link directly
   to `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`. Only ask once, after explaining
   why ("So transactions are captured even when the app is closed").

2. **In-app OEM guide:** Detect device manufacturer (`Device.manufacturer`) and
   show a tailored instruction card in Settings:
   - Xiaomi: `Settings → Apps → Manage Apps → Ledger → Battery saver → No restrictions`
   - Samsung: `Settings → Apps → Ledger → Battery → Unrestricted`
   - OnePlus: `Settings → Battery → Battery Optimization → Ledger → Don't optimize`

3. **Boot receiver:** Register `BOOT_COMPLETED` receiver to restart the
   NotificationListenerService after a reboot (OEM killers sometimes survive reboot).

4. **Graceful degradation:** If background reliability is poor on a device, the
   on-open catch-up (Phase 2 SmsOnOpenSource) is always there. Never make
   real-time the only path.

---

## 5. Permission Onboarding UX

Phase 4 introduces permissions that require extra explanation. Don't dump them
all at once — use a **staged onboarding flow** that requests permissions in
context, at the moment they're needed.

### Permission sequence

```
First app open (Phase 2 already):
  → READ_SMS (Android runtime dialog, explained: "to read bank messages")

Phase 4 first enable:
  → "Enable real-time automation?" card in Settings (not a popup)
     User taps "Set up" → step-by-step sheet

  Step 1 (Android only):
    RECEIVE_SMS — runtime dialog
    Explain: "Get notified the moment a transaction happens"

  Step 2 (Android only):
    Notification Access — deep-link to system settings
    Show exactly which toggle to flip (screenshot or animation)
    Explain: "For UPI apps that notify instead of SMS"

  Step 3 (Android — optional):
    Battery optimization exemption
    Explain: "Prevents your phone from sleeping before transactions are saved"

  Step 4 (iOS only):
    Shortcuts setup guide (§6 below)
```

### Settings permission status row

Each permission gets a status row so the user can see what's active:

```
REAL-TIME AUTOMATION

SMS (real-time)             Enabled  ✓       ← green
UPI Notifications           Not granted  →   ← tap to re-open system settings
Battery optimization        Unrestricted ✓
Background refresh          Enabled  ✓

iOS SHORTCUTS
Shortcut status             Not set up →     ← tap → setup guide
```

---

## 6. iOS Shortcuts Setup Guide (in-app)

> ⏳ **Deferred — Android ships first.** iOS support is **planned for a later
> milestone** (see `features/build-release.md §0`). This is the iOS plan, not dead
> reference — just not part of the current Android-first build.

The App Intent is silent and invisible once set up — but users need to create
the automation. An in-app guide is essential.

**A dedicated screen:** `Settings → iOS Automation → Set up Shortcuts`

```
┌─────────────────────────────────────────┐
│  ‹  Set up Shortcuts                     │
│                                          │
│  ① Open the Shortcuts app               │
│     [screenshot of Shortcuts icon]       │
│                                          │
│  ② Tap Automation → New Automation      │
│     [screenshot of + button]             │
│                                          │
│  ③ Choose "Message"                      │
│     Leave "From" empty (catches all)     │
│     [screenshot]                         │
│                                          │
│  ④ Add action: "Save to Ledger"         │
│     (search for it in the action bar)    │
│     text: [Shortcut Input]               │
│     sender: [Sender Name]               │
│     [screenshot]                         │
│                                          │
│  ⑤ Turn off "Ask Before Running"        │
│     [screenshot of toggle]               │
│                                          │
│  ⑥ Done. Test it by copying a bank      │
│     message and running the shortcut.    │
│                                          │
│      ┌────────────────────────────┐      │
│      │  Open Shortcuts →          │      │  ← deep-links to Shortcuts app
│      └────────────────────────────┘      │
└─────────────────────────────────────────┘
```

Also add a **"Test my setup"** button that:
1. Puts a sample financial string on the clipboard.
2. Tells the user to run their shortcut manually with it.
3. Watches for the intent to fire (polls the App Group queue for 30s).
4. Shows ✓ "Working!" or ✗ "Nothing received — check step 4".

---

## 7. New DB / Schema Additions

Phase 4 adds nothing new to the schema — it was designed in Phase 2 to handle
all sources. Verify these are already present:

- `raw_messages.source` already accepts `'NOTIFICATION'` — ✅
- `transactions.source` already has `'AUTO'` — ✅
- `raw_messages.sender` stores package names for notifications — ✅

One small addition: **known notification packages table** (or a config constant):
```sql
CREATE TABLE notification_packages (
  package_name TEXT PRIMARY KEY,
  label        TEXT NOT NULL,    -- "Google Pay"
  enabled      INTEGER DEFAULT 1
);
```
Seed with the list from §2.2. User can add/remove in Settings.

---

## 8. Folder Structure Additions

```
src/
├── ingestion/
│   └── sources/
│       ├── androidSmsReceiver.ts    ← fill in stub (Phase 4)
│       ├── androidNotification.ts   ← fill in stub (Phase 4)
│       └── iosAppIntent.ts          ← fill in stub (Phase 4)
│
├── native/                          ← NEW in Phase 4
│   ├── android/
│   │   ├── SmsReceiver.kt
│   │   ├── LedgerNotificationListener.kt
│   │   └── NativeSmsDAO.kt          ← writes raw_messages from native side
│   ├── ios/
│   │   ├── LedgerIntent.swift
│   │   └── SharedMessageQueue.swift ← App Group read/write
│   └── plugins/
│       ├── withAndroidSmsReceiver.ts   ← Expo config plugin
│       ├── withNotificationListener.ts
│       └── withIosAppIntent.ts
│
└── features/
    └── onboarding/
        ├── PermissionStatusRow.tsx
        ├── AutomationSetupSheet.tsx   ← staged permission flow
        └── IosShortcutsGuide.tsx
```

---

## 9. Feature Checklist (Phase 4 Definition of Done)

### Android real-time SMS
- [ ] `SmsReceiver.kt` BroadcastReceiver + native SQLite write
- [ ] Config plugin: manifest receiver + permissions
- [ ] JS bridge: DeviceEventEmitter for foreground delivery
- [ ] `AndroidSmsReceiverSource.subscribe()` + `fetch()` catch-up
- [ ] RECEIVE_SMS runtime permission with explanation

### Android UPI notifications
- [ ] `LedgerNotificationListener.kt` + known packages list
- [ ] Config plugin: service declaration
- [ ] JS bridge: event emission + catch-up fetch
- [ ] `AndroidNotificationSource.subscribe()` + `fetch()`
- [ ] Notification access deep-link + permission status row
- [ ] `notification_packages` table + Settings editor

### iOS App Intent
- [ ] `SaveToLedgerIntent.swift` + App Group container
- [ ] `SharedMessageQueue.swift` read/write bridge
- [ ] Config plugin: IntentsExtension target + App Group entitlement
- [ ] `IosAppIntentSource.fetch()` (drains App Group queue)
- [ ] In-app Shortcuts setup guide + "Open Shortcuts" deep-link
- [ ] "Test my setup" verification flow
- [ ] Permission status row (shortcut active / not set up)

### Background processing
- [ ] `expo-task-manager` background fetch task
- [ ] Registered on boot, runs pull sources
- [ ] Boot receiver (Android) to restart services after reboot

### Android battery optimization
- [ ] Battery exemption request (with explanation)
- [ ] `Device.manufacturer` detection → OEM-specific guide
- [ ] `BOOT_COMPLETED` receiver

### Settings & onboarding
- [ ] Staged permission onboarding flow (not all at once)
- [ ] Per-permission status rows with re-grant deep-links
- [ ] Notification packages editor (add/remove)
- [ ] iOS Shortcuts guide screen

### Reliability
- [ ] Phase 2 SmsOnOpenSource still active (catch-up safety net)
- [ ] All three layers feeding same pipeline, dedup keeps it clean
- [ ] Verified: same SMS via receiver + on-open → exactly one transaction

---

## 10. Build Order

1. **Android SMS receiver** — lowest complexity, highest value. Prove native →
   SQLite → JS pipeline works. This validates the whole native bridge pattern.
2. **Config plugin for SMS receiver** — nail the Expo plugin pattern here; it
   applies to all other native additions.
3. **Android notification listener** — same bridge pattern, different service.
4. **Battery optimization + OEM guide** — do this right after notification
   listener (it directly affects listener reliability).
5. **Background task** — add after both Android sources work.
6. **iOS App Intent** — different native pattern (Swift + App Group).
7. **iOS Shortcuts guide + test flow** — UX polish for the iOS path.
8. **Permission onboarding staged flow** — bring all the permission UX together.
9. **End-to-end reliability testing** — simulate kill/Doze/OEM kill, verify
   catch-up layers recover correctly.

---

## 11. Out of Scope

- ❌ Server-side ingestion, webhooks, bank APIs
- ❌ Multi-device sync (all sources write to local SQLite only)
- ❌ Windows/web/macOS (React Native only)
- ❌ iOS background SMS reading (Apple does not provide this API — ever)

---

## 12. Open Questions (decide before building)

1. **Native SQLite writes from the receiver:** should the native `SmsReceiver.kt`
   write directly to SQLite (no JS needed, works while app is killed), or queue
   to a file and let JS import on next open? Direct SQLite write is cleaner but
   requires a native DAO. Recommended: direct SQLite write.

2. **Notification listener truncation:** when a bank notification is truncated
   mid-amount (e.g. "Rs.1" cut off), always send to Review Queue regardless of
   confidence. Confirm threshold handling.

3. **iOS App Group ID:** needs to be set before building (`group.com.aitreya.ledger`
   or whatever the bundle ID is). Can't change after first install without
   clearing the shared container.

