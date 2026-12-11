# Pocket Ledger

An Android expense tracker that logs transactions from the alerts your bank already sends, by SMS and by email. Everything stays on the phone: no account, no server, no analytics.

Most Indian banks send a message for every payment. Pocket Ledger reads those messages, pulls out the amount, merchant, account and date, and puts each transaction in a review queue for you to confirm, edit or ignore. Indian banks are stopping SMS alerts for small UPI payments from January 2027, so the app also reads alert emails.

## Features

**[Supported banks →](SUPPORTED_BANKS.md)** Covers which banks' SMS and emails are read, and how to request a new one.

- **Bank SMS:** about 355 parsing rules covering 50+ Indian banks, cards, wallets and payment apps.
- **Bank emails:** reads alerts from Gmail over IMAP with an app password. It searches only known bank senders, and the password stays in Android's encrypted storage. Included: HDFC Bank, slice, Bank of Baroda, ICICI Bank and YES Bank.
- **One payment, one entry:** when the same payment arrives as both an SMS and an email, it's recorded once. Matching uses the UPI/UTR reference, or else amount, time and account.
- **Review queue:** new transactions wait for your approval. You can also let complete ones be added automatically.
- **Learning:** "Remember this merchant" maps a payee to a category, so the next payment to them is categorised for you.
- **Splitting:** split a transaction with people. Totals count only your share, and paybacks are tracked.
- **Your own parsing rules:** paste a message the app can't read and build a rule from it.
- **Backup and restore:** the whole database in one file. CSV import and export too.

## Privacy

- All data lives in a SQLite database on the phone.
- The app makes one kind of network connection: to your mail server (`imap.gmail.com`), and only if you connect email. It signs in, searches for bank senders and downloads only those messages.
- The email app password is stored with `expo-secure-store` (Android Keystore). It is never written to the database, logs or backups.
- SMS access (`READ_SMS`) is used only to read bank alerts when the app is opened.

Because it reads SMS, the app can't be distributed through Google Play. It's meant to be built and sideloaded.

## Install

Download the APK from [Releases](../../releases) and open it on the phone (allow installs from unknown sources once). Release builds are for 64-bit ARM phones (`arm64-v8a`), which covers nearly every Android phone from the last several years.

**"App blocked to protect your device".** In India, Google Play Protect blocks any app that reads SMS when it's installed from a browser, chat app or file manager. This applies to every app with SMS access, not just this one. Install it one of two ways:

- **Pause Play Protect while installing.** Open the Play Store, tap your profile picture → **Play Protect** → the gear icon, and turn off **Scan apps with Play Protect**. Install the APK, then turn the setting back on.
- **Install over USB from a computer.** Turn on USB debugging on the phone (Settings → About phone → tap **Build number** seven times, then Settings → System → Developer options → **USB debugging**), connect it, and run:

  ```sh
  adb install -r ledger-<version>-arm64.apk
  ```

  Installs over USB aren't blocked, and `-r` updates an installed copy without losing its data.

To read bank emails, create a Gmail [app password](https://myaccount.google.com/apppasswords) (needs 2-Step Verification). Then go to **Settings → Sources & rules → Email alerts → Connect**.

## Build from source

Needs Node.js 20+, JDK 17 and the Android SDK.

```bash
npm install
npx expo run:android            # debug build on a connected phone or emulator
npm test                        # Jest test suite
npx tsc --noEmit                # typecheck
```

Release APK for 64-bit ARM phones:

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
# → android/app/build/outputs/apk/release/app-release.apk
```

The generated `android/` folder isn't committed.

**Signing.** `plugins/withReleaseSigning.js` signs release builds with your own key. It reads the key's settings from Gradle properties, best kept outside the repo in `~/.gradle/gradle.properties`:

```properties
LEDGER_RELEASE_STORE_FILE=/path/to/release.jks
LEDGER_RELEASE_STORE_PASSWORD=...
LEDGER_RELEASE_KEY_ALIAS=ledger
LEDGER_RELEASE_KEY_PASSWORD=...
```

Without these properties, release builds fall back to the public debug key. Android only installs an update signed with the same key as the installed app. A build signed with any other key needs an uninstall first, which deletes the app's data, so take a backup before switching. APKs on the Releases page are signed with the project's own key.

## How it works

```
SMS inbox ─┐                                   ┌─> transaction (auto-added)
           ├─> prefilter ─> parse ─> match ─>──┤
Gmail ─────┘   (allowlist)  (rules)  (dedup)   └─> review queue ─> you
```

1. **Sources:** `src/ingestion/sources/` reads new SMS since the last open, and new bank emails over IMAP (`modules/expo-imap` is a small Kotlin TLS socket; the IMAP protocol and MIME decoding are in TypeScript under `src/ingestion/email/`).
2. **Prefilter:** only allowlisted senders get through. OTPs, promotions and statements are dropped.
3. **Parse:** declarative regex rules (`src/db/seed*.ts`) extract amount, type, merchant, account, reference and time.
4. **Match:** `src/ingestion/matchExisting.ts` decides whether a message is a new payment or a copy of one already recorded.
5. **Commit or review:** complete transactions can be added automatically. Everything else waits in the review queue.

## Project layout

| Path | What's there |
|---|---|
| `src/app/` | Screens (expo-router, file-based routes) |
| `src/ingestion/` | Pipeline: sources, prefilter, rules engine, duplicate matching, email/IMAP |
| `src/db/` | SQLite schema, migrations, seeded parsing rules |
| `src/dao/` | Database access |
| `src/features/`, `src/components/` | UI building blocks |
| `src/backup/` | Backup and restore |
| `modules/` | Local Expo native modules (SMS reader, IMAP socket) |
| `plan/` | Design notes and feature specs written while building the app |

Stack: Expo SDK 56, React Native 0.85, expo-router, expo-sqlite, Zustand, Reanimated, Jest.

## Limitations

- Android only.
- Small Bank of Baroda UPI payments may be missed once SMS alerts stop: BoB doesn't email UPI alerts.
- Email sync runs when the app is opened. There is no background sync.
- Email parsing rules exist for five banks so far. Other banks' emails are ignored until a rule is added. To get one added, see [Request a bank or email format](SUPPORTED_BANKS.md#request-a-bank-or-email-format).

## License

[MIT](LICENSE)
