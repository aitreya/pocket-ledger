# Build & Release Strategy — Cross-Phase Feature

> How this app actually gets built, versioned, and onto a phone — given that it is
> **sideloaded** (no public app stores) and grows native requirements phase by
> phase. This doc is the operational counterpart to the feature specs: it answers
> "I changed the code — how does it reach my device, and how does the database
> survive the update?"
>
> Tooling: **EAS Build** + **EAS Update** (Expo Application Services).

---

## 0. The Constraint That Shapes Everything

The Phase 2 decision to **read SMS** means the app **cannot** be published to the
Google Play Store (restricted `READ_SMS`/`RECEIVE_SMS` policy). So distribution is
**sideload-only**:

- **Android:** EAS **internal distribution** → an install URL / APK you open on
  your own device. No store listing, no review.
- **iOS:** sideloading is harder (Apple doesn't allow free-form APK-style
  installs). The realistic personal-use paths need a **paid Apple Developer
  account** (₹/$99 per year) — see §4. **If you only target Android, none of the
  iOS section applies.**

> **✅ DECIDED: Android-first; iOS deferred to a later milestone (planned, not
> dropped).** Android ships first via sideload. iOS support **will** come — when
> it does it uses the §4 path (paid Apple Developer account, TestFlight/ad-hoc,
> App Group, iOS Shortcuts automation). The iOS sections across the plan are live
> design, just not part of the current Android-first build.
>
> **✅ DECIDED: bundle id = `com.aitreya.ledger`.** Lock this before the first build.
> Changing it later means a fresh install with no data carryover — so if a rename
> is likely, take a backup (`backup-restore.md`) and plan to restore into the
> renamed app. **Keep the id identical on iOS** when that milestone starts; pick
> the **App Group id** (e.g. `group.com.aitreya.ledger`) then — it can't change after
> the first iOS install.

---

## 1. Expo Go vs. Dev Build vs. Standalone

| Build type | Runs native modules? | Use for |
| :--- | :--- | :--- |
| **Expo Go** | ❌ no custom native | Phase 1 only (pure JS/SDK APIs) — fast iteration |
| **Dev build** (custom dev client) | ✅ yes | Phase 2+ (SMS receiver, notif listener, ExecuTorch, App Intents) — daily dev |
| **Standalone** (internal/preview) | ✅ yes | the build you actually install and live on |

**Key transition:** Phase 1 can be developed in **Expo Go** (no native modules
yet). The moment Phase 2 adds the SMS broadcast receiver / config plugin, you
**must** move to a **dev build** — Expo Go can't load it. Plan to create the dev
build at the start of Phase 2 (it's already the first item in `phase2/spec.md §11`
build order).

---

## 2. EAS Build Profiles (`eas.json`)

Three profiles cover the whole lifecycle:

```jsonc
{
  "build": {
    "development": {
      "developmentClient": true,       // dev client for native modules
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "channel": "development"
    },
    "preview": {                        // the sideload build you install + use
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "ios":     { "simulator": false },// real device, ad-hoc/TestFlight
      "channel": "preview"
    },
    "production": {                      // signed "release" of a personal build
      "distribution": "internal",       // still NOT the Play Store
      "android": { "buildType": "apk" },
      "channel": "production",
      "autoIncrement": true             // bump versionCode/buildNumber
    }
  }
}
```

- All profiles use `distribution: "internal"` — **there is no store profile**, by
  design.
- "production" here means "the stable build I install on my real phone," not a
  store submission. Same sideload mechanism, just the channel for stable releases.
- Android emits an **APK** (directly installable) rather than an AAB (store-only).

---

## 3. Android Distribution (primary)

1. `eas build --profile preview --platform android`.
2. EAS returns an **install URL + QR**; open it on the phone → download → install
   (allow "install from unknown sources" once).
3. For updates that are **JS-only**, ship via **EAS Update** (§6) — no reinstall.
4. For updates with **native changes** (new permission, new module, config-plugin
   change), produce a new APK and reinstall over the top (data persists, §5).

**Battery/OEM note:** after install, the Phase 4 battery-exemption + OEM guidance
(`phase4/spec.md §4`) applies to keep background capture alive. Not a build
concern, but part of "release readiness" on Android.

---

## 4. iOS Distribution (DEFERRED — later milestone)

> ⏳ **Deferred** per the Android-first decision (§0). iOS is planned, not dropped
> — this is the path it'll take. Nothing here needs doing in the current milestone.

Only needed if you want the app — and Phase 4 Shortcuts automation — on an iPhone.
**Requires a paid Apple Developer account.** Two viable personal paths:

| Path | How | Trade-offs |
| :--- | :--- | :--- |
| **TestFlight** (recommended) | EAS submit to App Store Connect → internal TestFlight | Easiest re-install; builds expire ~90 days; needs a (minimal) App Store Connect record; no public review for internal testers |
| **Ad-hoc** | register device UDIDs in the dev portal → ad-hoc provisioning profile → install via EAS internal link | No App Store Connect; capped device count; must re-register new devices |

iOS-specific build requirements (set **before the first iOS build**):

- **App Group ID** (e.g. `group.com.aitreya.ledger`) for the Phase 4 App Intent's
  shared container — **cannot be changed after install** without clearing the
  shared container (`phase4/spec.md §12 Q3`). **Decide this once, up front.**
- **IntentsExtension target** + App Group entitlement on both targets, injected
  via the Phase 4 config plugin (`withIosAppIntent.ts`).
- iOS 16+ for App Intents (older devices fall back to clipboard).

> While iOS is deferred, skip this section — Android sideload is self-sufficient.
> Revisit it when the iOS milestone starts.

---

## 5. Database Migrations on Update (the critical correctness path)

The DB **persists across app updates** (reinstall-over-the-top keeps app data).
So every release must migrate the existing schema safely:

- **`PRAGMA user_version`** drives an ordered, **forward-only** migration runner
  (already in `phase1/spec.md §2.4`). It runs on every app start.
- **Rules:**
  - Migrations are **append-only and idempotent** — never edit a shipped
    migration; add the next one.
  - Migrations are **additive** where possible (new tables/columns nullable or
    defaulted) so old rows keep working — every phase's schema section already
    follows this.
  - **Never destructive without a backup prompt.** Any migration that drops/rewrites
    data should trigger a "back up first?" nudge (ties to `backup-restore.md`).
- **Test the upgrade path, not just fresh install:** install previous version →
  add data → install new build → verify migrations ran and data is intact. This is
  the single most important release test (it's in every phase's test section).
- **Phase ↔ schema_version map** (keep a table in code so backups/restores know
  what they're dealing with): v1 = Phase 1, v2 = Phase 2 (+raw_messages/routes),
  v3 = Phase 3 (route columns), v4 = Phase 4 (notification_packages), v5 = Phase 5
  (llm_* columns). Bump on every schema-changing release.

---

## 6. OTA Updates (EAS Update) — what can skip a rebuild

EAS Update ships **JS bundle + asset** changes over the air to installed builds on
the same `channel`/`runtimeVersion` — no reinstall:

| Change | OTA-able? |
| :--- | :--- |
| Categorization logic, regex rules, LLM prompt tweaks, UI, copy | ✅ OTA |
| New JS-only screens, bug fixes, threshold tuning | ✅ OTA |
| New native module, new permission, config-plugin change, SDK upgrade | ❌ rebuild + reinstall |
| Schema migration | ✅ ships in JS (runs on start) — but pair with a rebuild if it accompanies native changes |

- Set **`runtimeVersion`** policy (e.g. `appVersion` or a fingerprint) so OTA
  bundles only land on compatible native builds — a mismatched OTA over an old
  native shell is the classic footgun.
- Practically: lots of Phase 3/5 work (rules, prompts, scoring) can ship OTA;
  Phase 2/4 native additions require fresh APKs.

---

## 7. Versioning

- **Semantic-ish app version** in `app.json` (`1.0.0` Phase 1, minor bumps per
  feature, etc.) — human-facing, shown in Settings → About.
- **`versionCode` (Android) / `buildNumber` (iOS)** auto-incremented by EAS
  (`autoIncrement` on the production profile) — required to be monotonic for
  installs to upgrade cleanly.
- **`runtimeVersion`** governs OTA compatibility (§6).
- Tie the **About screen** version string to the build so a bug report is
  traceable to an exact build.

---

## 8. Config, Secrets & Plugins

- **Config plugins** (Phase 2/4) inject the SMS receiver, notification-listener
  service, App Intent, and permissions into the native manifests at build time
  (`AndroidManifest.xml` / `Info.plist`). They run during EAS prebuild — no
  manual native editing, no ejection.
- **Build-time secrets:** none required for core function. (No analytics keys, no
  server.) Use **EAS Secrets** only if a build-time value ever appears.
- **Runtime secrets:** the Phase 5 **API key is user-entered** at runtime into
  `expo-secure-store` — it is **never** in the build, repo, or `eas.json`.
- **`.gitignore`/safety:** no plaintext keys ever committed; the only credentials
  are user-held (API key) and Apple/Google signing creds (managed by EAS).

---

## 9. Release Checklist (per build that ships to your device)

- [ ] Migrations tested on an **upgrade-from-previous** install (not just fresh).
- [ ] `user_version` bumped + new migration added if schema changed.
- [ ] **Backup taken** before installing a release with a destructive migration.
- [ ] `versionCode`/`buildNumber` incremented; About-screen version correct.
- [ ] If native changed → new APK; if JS-only → EAS Update is sufficient.
- [ ] `runtimeVersion` matches between the OTA bundle and the installed native build.
- [ ] Permissions/flows that changed re-verified (SMS, notif, battery — Android).
- [ ] Dark mode + largest dynamic type sane on changed screens.
- [ ] (iOS, if used) App Group ID unchanged; TestFlight build not expired.

---

## 10. Build Order (when to set each piece up)

1. **Now / Phase 1:** develop in **Expo Go**; no `eas.json` needed yet beyond
   defaults. Ship Phase 1 as a `preview` APK once for the first real install.
2. **Start of Phase 2:** author `eas.json` (3 profiles), create the **dev build**
   (custom dev client) — this is the first Phase 2 task and de-risks the native
   layer.
3. **Phase 2+:** adopt **EAS Update** for JS-only iteration between APK rebuilds.
4. **Phase 4 (if iOS):** decide the **App Group ID** up front; set up TestFlight
   or ad-hoc; config plugins for the App Intent.
5. **Ongoing:** keep the phase↔schema_version map current; run the release
   checklist every time a build lands on the phone.

---

### Decisions
1. **iOS:** ✅ **Android-first; iOS deferred to a later milestone** (planned, not
   dropped). Needs a paid Apple Developer account + App Group id when it starts (§4).
2. **Bundle id:** ✅ `com.aitreya.ledger`, locked before first build. May change later
   → would require backup + restore into the renamed app (no in-place carryover).
3. **OTA vs. rebuild discipline:** adopt `runtimeVersion = appVersion` (simple) so
   OTA never lands on an incompatible native shell. *(recommended, proceed)*
