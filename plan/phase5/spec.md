# Offline Ledger — Phase 5: LLM Parsing Fallback

> When the regex pipeline can't extract clean transaction data from an SMS,
> Phase 5 passes the raw text to an LLM and tries again. Same pipeline,
> same output shape, same confidence scoring — just a smarter extractor as
> a second attempt before giving up and sending to the Review Queue.
>
> **Local model first.** Raw SMS contains financial data — it should never
> leave the device by default. API fallback is opt-in with an explicit
> privacy warning and a user-supplied key.
>
> **Review Popup:** Phase 5 improves popup card pre-fill for previously
> unrecognised messages — LLM fills in missing merchant and suggests a category
> when Phase 3 has no route. Nothing auto-commits; the popup is still the gate.
> See `plan/features/review-popup/spec.md`.

---

## 0. Where It Fits in the Pipeline

Phase 2 pipeline, unchanged:
```
raw text → prefilter → regex parse → confidence score → commit / Review Queue
```

Phase 5 adds one step between regex and confidence scoring:

```
raw text → prefilter → regex parse
                            ↓
                    confidence < threshold
                    OR amount not found?
                            ↓ yes
                       LLM extraction ← Phase 5
                            ↓
                    merge regex + LLM results
                            ↓
                    confidence score → commit / Review Queue
```

LLM only fires when regex already failed or scored too low. If regex confidently
found everything, LLM is skipped entirely — no wasted inference.

---

## 1. Trigger Condition

```ts
// src/ingestion/queue.ts

const regexResult = parse(msg.body)

const shouldTryLlm =
  llmEnabled() &&
  (regexResult.amount === null || confidenceScore(regexResult) < LLM_TRIGGER_THRESHOLD)

const parsed = shouldTryLlm
  ? mergeResults(regexResult, await llmExtract(msg.body))
  : regexResult
```

`LLM_TRIGGER_THRESHOLD` default: **0.5** (configurable in Settings).

Trigger conditions — LLM fires if ANY of:
- `amount` not found by regex
- `type` (DEBIT/CREDIT) not found
- confidence score below threshold

LLM is NOT triggered if:
- regex confidence ≥ threshold (don't waste inference on already-good results)
- LLM is disabled in Settings
- Message was already processed with LLM (re-runs use cached result)

---

## 2. Extraction Task

The LLM is given a single structured extraction prompt — not a general chat.
This is a simple task that even a 1B parameter model handles reliably.

```ts
const SYSTEM_PROMPT = `
You are a financial SMS parser for Indian bank and UPI messages.
Extract transaction details AND suggest a category. Return ONLY valid JSON:
{
  "amount": number or null,
  "type": "DEBIT" or "CREDIT" or null,
  "merchant": "string or null (merchant/payee name, cleaned)",
  "upiId": "string or null (VPA like name@bank)",
  "accountLast4": "string or null",
  "refId": "string or null (UPI ref, txn ID)",
  "suggestedCategory": "string or null",
  "categoryConfidence": "high" or "medium" or "low" or null
}
Rules:
- amount is always a positive number (magnitude only, no sign)
- type is DEBIT if money left the account, CREDIT if money arrived
- merchant is the payee/receiver name, not the bank name
- suggestedCategory must be one of the provided categories, or null if unsure
- categoryConfidence reflects how certain you are about the category
- If a field cannot be determined with confidence, return null
- Return ONLY the JSON object, no explanation
`.trim()

// Categories are injected at call time so the LLM picks from the user's actual list
function buildPrompt(rawText: string, categories: string[]): string {
  return SYSTEM_PROMPT.replace(
    'one of the provided categories',
    `one of: ${categories.join(', ')}`
  ) + `\n\nSMS: "${rawText}"`
}

const userMessage = `SMS: "${rawText}"`
```

**Result merging:** regex + Phase 3 routing take priority. LLM fills nulls
and contributes a category suggestion when no route was matched.

```ts
function mergeResults(regex: ParsedMessage, llm: LlmResult, routedCategory: string | null): ParsedMessage {
  return {
    // parsing fields: regex wins, LLM fills gaps
    amount:       regex.amount       ?? llm.amount,
    type:         regex.type         ?? llm.type,
    merchant:     regex.merchant     ?? llm.merchant,
    upiId:        regex.upiId        ?? llm.upiId,
    accountLast4: regex.accountLast4 ?? llm.accountLast4,
    refId:        regex.refId        ?? llm.refId,
    // category: Phase 3 routing table wins; LLM suggestion is fallback
    // (routing table is authoritative — user taught it explicitly)
    suggestedCategory:     routedCategory ?? llm.suggestedCategory,
    categorySource:        routedCategory ? 'route' : 'llm',
    categoryConfidence:    routedCategory ? 'high'  : llm.categoryConfidence,
    // metadata
    llmUsed: true,
    llmModel: currentLlmModel(),
  }
}
```

---

## 3. Local Model Options (Platform-Specific)

### 3.1 Cross-platform: react-native-executorch (recommended)
Meta's ExecuTorch framework runs quantized models on-device for both Android
and iOS from a single JS API.

- **Model:** Llama 3.2 1B (quantized INT4) ≈ 700 MB download
- **Performance:** ~15–40 tokens/sec on modern phones (fast enough for a
  ~50-token extraction response)
- **Android:** works on Android 9+ with any reasonably modern CPU; GPU/NPU
  acceleration on supported chipsets
- **iOS:** works on iPhone 12+; accelerated via Metal on Apple Silicon chips

```ts
// src/llm/localModel.ts
import { LLM } from 'react-native-executorch'

let model: LLM | null = null

export async function loadLocalModel() {
  model = await LLM.load({
    modelSource: require('../assets/models/llama-3.2-1b-q4.bin'),
    // or remote URL for lazy download on first use
  })
}

export async function extractWithLocalModel(smsText: string): Promise<string> {
  if (!model) throw new Error('Model not loaded')
  return model.generate(SYSTEM_PROMPT + '\n' + smsText, {
    maxTokens: 128,   // extraction response is tiny
    temperature: 0,   // deterministic extraction, no creativity
  })
}
```

### 3.2 Android: Gemini Nano (on-device, no download)
Available on Pixel 8+, Samsung Galaxy S24+, and expanding. Zero storage cost
since the model is part of the OS. Best option when available.

- Check availability at runtime: `await GeminiNano.isAvailable()`
- Falls back to ExecuTorch if not available
- Accessed via `@google-ai/edge-sdk` or a React Native bridge

### 3.3 iOS: Core ML / Apple Intelligence

> ⏳ **Deferred — Android ships first.** iOS support is **planned for a later
> milestone** (see `features/build-release.md §0`). This is the iOS plan, not dead
> reference — just not part of the current Android-first build.

Available on iPhone 15 Pro+ running iOS 18+. No good React Native bridge
yet (mid-2026) — monitor `react-native-coreml` ecosystem.
Falls back to ExecuTorch on unsupported devices.

### 3.4 Model Selection Priority (runtime)

```ts
async function getLlmBackend(): Promise<LlmBackend> {
  if (Platform.OS === 'android' && await GeminiNano.isAvailable())
    return 'gemini-nano'                          // best: no download, fast
  if (await ExecuTorchModel.isLoaded())
    return 'executorch'                           // good: downloaded, local
  if (apiKeyConfigured() && apiBackendEnabled())
    return 'api'                                  // opt-in: leaves device
  return 'none'                                   // skip LLM for this message
}
```

---

## 4. API Fallback (Opt-in)

When no local model is available and the user has explicitly enabled it.

### Privacy warning (shown once on enable, and in Settings)
```
┌─────────────────────────────────────────┐
│  ⚠  API mode sends SMS text off-device  │
│                                          │
│  Your bank messages contain sensitive    │
│  financial information. When API mode    │
│  is on, unrecognized messages are sent   │
│  to the API provider you configure.      │
│                                          │
│  • Your API key is stored locally only   │
│  • No data passes through our servers    │
│  • Disable any time in Settings          │
│                                          │
│  [ Cancel ]          [ I understand, enable ] │
└─────────────────────────────────────────┘
```

### Supported providers (user picks one, brings own key)

| Provider | Model | Why |
| :--- | :--- | :--- |
| **Groq** | `llama-3.1-8b-instant` | Fastest, cheapest, ~$0.00005/extraction |
| **Anthropic** | `claude-haiku-4-5` | Best structured output reliability |
| **OpenAI** | `gpt-4o-mini` | Widely familiar |
| **Gemini** | `gemini-2.0-flash` | Good, free tier available |

All providers use the same prompt and return the same JSON shape.

```ts
// src/llm/apiBackend.ts
async function extractWithApi(smsText: string): Promise<string> {
  const { provider, apiKey, model } = getApiConfig()
  // unified call via each provider's SDK
  // system prompt + user message → JSON response
}
```

API key stored in **`expo-secure-store`** (Keychain/Keystore), never in
AsyncStorage or SQLite.

---

## 5. Confidence Score Update (Phase 5)

LLM-sourced fields get slightly lower confidence bonuses than regex-sourced
fields because LLMs can hallucinate.

```
Parsing fields:
  LLM-extracted amount              → +0.35   (vs regex +0.50)
  LLM-extracted type                → +0.20   (vs regex +0.25)
  LLM-extracted merchant            → +0.10   (vs regex +0.15)

Category suggestion:
  LLM category, confidence "high"   → +0.10
  LLM category, confidence "medium" → +0.05
  LLM category, confidence "low"    → +0.00   (treated as no suggestion)
  Phase 3 route (always beats LLM)  → +0.15   (unchanged from Phase 3)

Model bonus:
  Local model                       → +0.05
  API model                         → +0.00

Combined cap: LLM-only result (no regex, no route) never exceeds 0.75
→ Regex + LLM + route can still hit 1.0
```

A transaction parsed and categorized entirely by LLM tops out at 0.75.
Default auto-commit threshold is 0.85 → LLM-only goes to Review Queue with
a pre-filled category suggestion the user can confirm or change in one tap.
Lowering the threshold to 0.70 allows LLM-only auto-commits for users who
trust it — gated behind the review popup design (separate doc, coming next).

---

## 6. Caching (don't re-infer the same message)

LLM inference is slow (~1–3s local, ~200ms API). Cache results in the DB:

```sql
ALTER TABLE raw_messages ADD COLUMN llm_json     TEXT;    -- LLM extraction result
ALTER TABLE raw_messages ADD COLUMN llm_model    TEXT;    -- which model/backend was used
ALTER TABLE raw_messages ADD COLUMN llm_at       INTEGER; -- epoch ms
```

On re-process (user hits "Re-process" in Settings):
- If `llm_json` is already populated and `llm_model` matches current backend → use cached
- If model changed (e.g., switched from API to local) → re-infer and update cache

---

## 7. Model Download UX

ExecuTorch model (~700 MB) needs a one-time download. Handle this gracefully:

```
Settings → LLM Parsing → Local Model

┌─────────────────────────────────────────┐
│  Local Model (Llama 3.2 1B)              │
│                                          │
│  Not downloaded                          │
│  700 MB · Wi-Fi recommended              │
│                                          │
│  [ Download ]                            │
└─────────────────────────────────────────┘
```

- Download only on Wi-Fi by default (configurable).
- Progress bar during download.
- Model stored in `expo-file-system` documents directory (persists across updates).
- "Delete model" option to reclaim storage.
- If download fails mid-way → resume support (chunked download).
- Show storage remaining before download starts.

On first LLM trigger with no model downloaded: silent skip (go to Review Queue),
show a one-time nudge: "X messages couldn't be parsed — download the local model
to improve this."

---

## 8. Settings UI

New **LLM Parsing** section in Settings:

```
LLM PARSING

Parse unrecognized messages with AI       ✓ (toggle)

Local Model
  Llama 3.2 1B (on-device)           Downloaded ✓
  Storage: 712 MB             [ Delete model ]
  Last used: 2 hours ago

Device AI
  Gemini Nano                    Available ✓ (Pixel 9)
  (used automatically when available, no download)

API Fallback                              ✗ (toggle, off by default)
  Provider          [ Groq ▾ ]
  API Key           ••••••••••••   [ Change ]
  ⚠ Messages sent to Groq's servers

Trigger threshold
  Run LLM when regex confidence below  [ 0.5 ▾ ]

Auto-commit threshold (LLM results)
  [ Always review ] [ 0.65 ] [ 0.70 ] [ 0.75 ]
  Default: Always review

Test LLM
  Paste a sample SMS → see extraction result
```

---

## 9. `parsed_json` Schema Addition

```ts
interface ParsedMessage {
  // ... existing Phase 2/3 fields ...

  // Phase 5 additions
  llmUsed:    boolean
  llmModel:   string | null     // 'gemini-nano' | 'executorch' | 'groq' | etc.
  llmRaw:     string | null     // raw LLM JSON string (for debug)
  llmFields:  string[]          // which fields came from LLM vs regex
}
```

In the Review Queue card, show a small badge on LLM-parsed transactions:
`✦ AI-parsed` with the model name on tap (transparency + debuggability).

---

## 10. Feature Checklist (Phase 5 Definition of Done)

### Pipeline integration
- [ ] `LLM_TRIGGER_THRESHOLD` check in `queue.ts`
- [ ] `mergeResults()` — regex fields take priority, LLM fills nulls
- [ ] LLM confidence bonuses in `confidence.ts`
- [ ] LLM result cached in `raw_messages` (`llm_json`, `llm_model`, `llm_at`)
- [ ] LLM-only confidence cap (≤ 0.75)

### Local model (ExecuTorch)
- [ ] `react-native-executorch` integrated
- [ ] Llama 3.2 1B model download (Wi-Fi only default, progress bar, resume)
- [ ] Model storage in documents dir, "Delete model" option
- [ ] Temperature=0 extraction, max 128 tokens
- [ ] Graceful skip if not downloaded (silent, nudge toast)

### Gemini Nano (Android)
- [ ] Runtime availability check (`GeminiNano.isAvailable()`)
- [ ] Gemini Nano backend wired up
- [ ] Takes priority over ExecuTorch when available

### API fallback
- [ ] Privacy warning on first enable (can't be dismissed without reading)
- [ ] Provider selector (Groq, Anthropic, OpenAI, Gemini)
- [ ] API key stored in `expo-secure-store`
- [ ] Unified API call adapter (same prompt → same JSON shape)
- [ ] API errors handled gracefully (timeout → skip LLM, not crash)

### Settings
- [ ] LLM Parsing section: master toggle, model status, API config
- [ ] Trigger threshold slider
- [ ] Auto-commit threshold for LLM results
- [ ] "Test LLM" paste-and-extract tool
- [ ] Model download UX (progress, Wi-Fi gate, delete)

### Review Queue / transparency
- [ ] `✦ AI-parsed` badge on LLM-sourced transactions
- [ ] Model name visible on tap
- [ ] `llmFields` tracked so UI can show which fields are LLM vs regex

---

## 11. Build Order

1. **Pipeline hook** — add `shouldTryLlm` + `mergeResults` to `queue.ts` (no
   model yet, just the wiring).
2. **ExecuTorch integration** — download flow + basic extraction, test with
   golden SMS corpus.
3. **Confidence adjustments** — tune LLM bonuses + caps, verify Review Queue
   routing behavior.
4. **LLM result caching** — schema migration + cache-hit path in queue.
5. **Gemini Nano** — runtime check + backend, fallback chain.
6. **Settings UI** — model status, download, thresholds.
7. **API fallback** — privacy warning + provider adapters + secure key storage.
8. **Review Queue badge** — `✦ AI-parsed` transparency UI.
9. **Test LLM tool** in Settings.

---

## 12. What Phase 5 Does NOT Do

- ❌ LLM category suggestion **overriding** Phase 3's routing table — the
  routing table always wins when a route exists. LLM category is only used
  when no route matched (fills the gap, doesn't replace learned mappings).
- ❌ Training or fine-tuning any model (inference only).
- ❌ Storing raw SMS text in any cloud service without explicit opt-in.
- ❌ Replacing the regex engine — regex runs first, always. LLM is a fallback.

---

## 13. Relationship to Other Phases

```
Phase 2: regex pipeline → handles ~70% of messages well
Phase 3: UPI ID + learned routes → categorizes correctly
Phase 5: LLM fallback → handles the remaining ~30% regex misses
Phase 4: real-time delivery → same pipeline, just faster arrival

After Phase 5, the pipeline path for a hard message looks like:
  SMS arrives → regex fails → LLM extracts amount/type/merchant + suggests category
             → Phase 3 routing table checked (wins if route exists)
             → if no route: LLM category suggestion used as pre-fill
             → confidence scored → auto-commit or Review Queue (with pre-filled card)
```

