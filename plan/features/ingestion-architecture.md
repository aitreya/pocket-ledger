# Ingestion Architecture — Generic Pipeline

> Shared reference for Phase 2 and Phase 4. Defines the source interface and
> processing pipeline so every ingestion source is plug-and-play.
>
> **Phase 2** builds two pull sources (Android SMS on open, iOS clipboard on open)
> and the full pipeline. **Phase 4** adds four push/pull sources (Android
> BroadcastReceiver, Android NotificationListener, iOS App Intent, enhanced
> clipboard) by filling in stubs — zero pipeline changes.

---

## 1. The Core Idea

```
Source A  ─┐
Source B  ─┼──→  [ RawMessage[] ]  ──→  ProcessingQueue  ──→  DB / Review Queue
Source C  ─┘
```

A **source** produces `RawMessage` objects. The **pipeline** never knows or
cares where they came from. Adding a Phase 4 source = one new file + register it.

---

## 2. Types

```ts
// src/ingestion/types.ts

export type SourceId =
  | 'sms-on-open'           // Phase 2 — Android, pull on app open
  | 'clipboard'             // Phase 2 — iOS/Android, pull on app open
  | 'android-sms-receiver'  // Phase 4 — Android real-time broadcast
  | 'android-notification'  // Phase 4 — Android NotificationListenerService
  | 'ios-app-intent'        // Phase 4 — iOS App Intent via Shortcuts

export interface RawMessage {
  id: string          // UUID generated before insert
  source: SourceId
  sender: string      // e.g. 'VM-HDFCBK', 'com.phonepe.app', 'clipboard'
  body: string        // raw unmodified text — never edited after capture
  receivedAt: number  // epoch ms from the message itself, not when we read it
}

export interface MessageSource {
  id: SourceId
  platform: 'android' | 'ios' | 'both'

  // Pull-based: called on app open, returns batch of new messages (Phase 2+)
  fetch?(): Promise<RawMessage[]>

  // Push-based: registered once at init, fires per message in real-time (Phase 4)
  // Returns cleanup/unsubscribe function
  subscribe?(onMessage: (msg: RawMessage) => void): () => void
}
```

---

## 3. Ingestion Engine

```ts
// src/ingestion/engine.ts

class IngestionEngine {
  private sources: MessageSource[] = []
  private pushCleanups: (() => void)[] = []

  register(source: MessageSource) {
    this.sources.push(source)
  }

  // Called on every app foreground — Phase 2 entry point
  async runPullSources() {
    for (const source of this.sources.filter(s => s.fetch && isEnabled(s.id))) {
      const messages = await source.fetch()
      await processBatch(messages)
    }
  }

  // Called once at app init — Phase 4 entry point (no-ops in Phase 2)
  mountPushSources() {
    for (const source of this.sources.filter(s => s.subscribe && isEnabled(s.id))) {
      const cleanup = source.subscribe!((msg) => processBatch([msg]))
      this.pushCleanups.push(cleanup)
    }
  }

  unmountPushSources() {
    this.pushCleanups.forEach(fn => fn())
    this.pushCleanups = []
  }
}

export const ingestionEngine = new IngestionEngine()
```

**App startup — wired once in `_layout.tsx`:**

```ts
// Phase 2: register pull sources
ingestionEngine.register(new SmsOnOpenSource())
ingestionEngine.register(new ClipboardSource())

// Phase 4: uncomment to add real-time sources (zero other changes)
// ingestionEngine.register(new AndroidSmsReceiverSource())
// ingestionEngine.register(new AndroidNotificationSource())
// ingestionEngine.register(new IosAppIntentSource())

ingestionEngine.mountPushSources()  // no-op in Phase 2

AppState.addEventListener('change', state => {
  if (state === 'active') ingestionEngine.runPullSources()
})
```

---

## 4. ProcessingQueue (source-agnostic)

```ts
// src/ingestion/queue.ts

async function processBatch(messages: RawMessage[]) {
  for (const msg of messages) {
    const hash = computeHash(msg.sender, msg.body, msg.receivedAt)
    if (await rawMessagesDAO.existsByHash(hash)) continue       // dedup

    if (!prefilter(msg)) {
      await rawMessagesDAO.insert({ ...msg, hash, status: 'IGNORED' })
      continue
    }

    await rawMessagesDAO.insert({ ...msg, hash, status: 'NEW' })

    const parsed     = parse(msg.body)
    const confidence = score(parsed)
    const route      = await matchMerchantRoute(parsed.merchant)

    if (!parsed.amount) {
      await rawMessagesDAO.setStatus(msg.id, 'PENDING', parsed, confidence)
      continue  // → Review Queue
    }

    if (confidence >= AUTO_COMMIT_THRESHOLD && autoCommitEnabled()) {
      await commitTransaction(msg, parsed, route, confidence)
      await rawMessagesDAO.setStatus(msg.id, 'COMMITTED')
    } else {
      await rawMessagesDAO.setStatus(msg.id, 'PENDING', parsed, confidence)
      // → Review Queue (Dashboard badge bumps)
    }
  }
}
```

---

## 5. Folder Structure

```
src/ingestion/
  types.ts                    ← RawMessage, MessageSource, SourceId
  engine.ts                   ← IngestionEngine
  queue.ts                    ← processBatch (source-agnostic)
  prefilter.ts                ← keyword gate
  parser.ts                   ← regex pipeline
  confidence.ts
  dedup.ts
  categorizer.ts              ← merchant_routes
  lastReadAt.ts               ← AsyncStorage bookmark per source
  sources/
    smsOnOpen.ts              ← Phase 2 ✅
    clipboard.ts              ← Phase 2 ✅
    androidSmsReceiver.ts     ← Phase 4 stub
    androidNotification.ts    ← Phase 4 stub
    iosAppIntent.ts           ← Phase 4 stub
    index.ts
  rules/
    index.ts
    hdfc.ts / icici.ts / sbi.ts / upi-generic.ts
    __tests__/                ← golden message corpus
```

---

## 6. The `lastReadAt` Bookmark

Each pull source tracks its own read position independently:

```
AsyncStorage key                          Value
'ingestion:lastReadAt:sms-on-open'    →  epoch ms
'ingestion:lastReadAt:clipboard'      →  hash of last processed content
```

- **First launch:** `sms-on-open` defaults to `Date.now() - 30 days` to catch
  recent history without importing years of messages.
- **After each `fetch()`:** bookmark advances to `Date.now()`.
- **Re-process:** resetting a bookmark re-reads from that point; dedup prevents
  double-inserts for messages already in `raw_messages`.

---

## 7. Reliability Layers (Phase 4)

```
Layer 1 — Real-time push (Phase 4)
  Android BroadcastReceiver + NotificationListener
  iOS App Intent (Shortcuts automation)

Layer 2 — On-open pull (Phase 2, stays active forever)
  SmsOnOpenSource — guaranteed catch-up every app open
  Catches anything Layer 1 missed (OEM kill, Doze, process death)

Layer 3 — Background fetch (Phase 4)
  expo-task-manager, ~15 min interval, OS-throttled
  Safety net for long gaps between opens
```

Dedup ensures all three layers overlapping safely — same message through
multiple layers always produces exactly one transaction.

---

## 8. iOS Ingestion Strategy

> ⏳ **Deferred — Android ships first.** iOS support is **planned for a later
> milestone** (see `features/build-release.md §0`). This is the iOS plan, not dead
> reference — just not part of the current Android-first build.

iOS cannot read SMS in the background. The strategy by phase:

### Phase 2 — Clipboard on open
`ClipboardSource` checks clipboard on every foreground. If content passes the
financial keyword pre-filter and hasn't been seen before, it enters the pipeline.
User copies a bank SMS → opens app → parsed automatically.

### Phase 4 — App Intent (silent, no app launch)
A Swift `AppIntent` exposed to Shortcuts. User creates one Personal Automation:

```
Trigger: Message Received (from: anyone)
Actions:
  IF [Message] contains "debited" OR "credited" OR "UPI" OR "₹" OR "Rs." OR "INR"
    Save to Ledger          ← your App Intent, fires silently
      text: [Shortcut Input]
      sender: [Sender Name]
  Otherwise → Stop
Run: Automatically
```

The intent writes to an **App Group shared container**. `IosAppIntentSource.fetch()`
drains it on every foreground and background fetch. **No app launch, no screen
flash.** Near-automatic after one-time setup.

Requires: iOS 16+, `IntentsExtension` target, App Group entitlement on both targets.
iOS 15 fallback: URL scheme (`ledger://parse?text=...`) — opens app but still
feeds the same pipeline.

### Why a global (no-sender) Shortcut
Banks frequently rotate DLT sender IDs (e.g. `AX-AXIS` → `DP-AXIS`). A global
catch-all Shortcut with an in-shortcut keyword filter handles sender changes
automatically — no user reconfiguration needed.
