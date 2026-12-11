#!/usr/bin/env node
/**
 * Captures the standard set of redesign screenshots from a USB-connected
 * Android phone running the dev build, so every phase can be compared
 * against the same screens.
 *
 * Usage:
 *   node scripts/screenshots.mjs "phase 2"          # all shots
 *   node scripts/screenshots.mjs "phase 2" --only home,ledger
 *   node scripts/screenshots.mjs "phase 2" --month "November 2026"
 *   node scripts/screenshots.mjs --list             # print shot names
 *
 * Output: plan/redesign/screenshots/<label>/NN-<name>.png (full resolution).
 * Those files hold real transaction data and are not committed.
 *
 * Needs: adb (on PATH or in %LOCALAPPDATA%/Android/Sdk/platform-tools), the
 * phone unlocked, and the app's JS bundle already loaded (Metro running).
 *
 * Everything is reached by tapping, the way a person would: tab bar, buttons,
 * rows, the month arrows. Elements are found by text / accessibility label
 * through `uiautomator dump`, not fixed coordinates, so the script survives
 * layout changes and doubles as a smoke test of navigation. Back is pressed
 * only to unwind what a shot opened (one press per screen or sheet), never on
 * a tab root, where Back would close the app.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const PKG = "com.aitreya.ledger";
const ROOT = resolve(import.meta.dirname, "..");
const SETTLE_MS = 1800; // animations + data load after each action
/** Month the data on the test phone lives in. Override with --month. */
const DEFAULT_MONTH = "October 2026";

// ---------------------------------------------------------------- shot list
// Each shot starts on a tab (tapped in the tab bar), then taps its way to
// the screen. After the capture the script backs out of what it opened.
// Step helpers: tab(name), tap(matcher), longPress(matcher), tapScrolling(matcher),
// scroll(dy), wait(ms).
const FIRST_TX = /, (spent|received) ₹/; // TxRow accessibility label
const SHOTS = [
  { name: "home", steps: [tab("Home")] },
  { name: "home-scrolled", steps: [tab("Home"), scroll(900)] },
  { name: "month-picker", steps: [tab("Home"), tap(/^Month: /)] },
  { name: "ledger", steps: [tab("Ledger")] },
  { name: "ledger-filters", steps: [tab("Ledger"), tap(/^Filter transactions$/)] },
  { name: "ledger-actions", steps: [tab("Ledger"), longPress(FIRST_TX)] },
  { name: "split", steps: [tab("Split")] },
  { name: "person", steps: [tab("Split"), tap(/open split/i)] },
  // The FAB hides after scrolling down, so scroll up first, as a person would.
  { name: "add-transaction", steps: [tab("Home"), scroll(-1400), tap(/^Add transaction$/)] },
  { name: "edit-transaction", steps: [tab("Ledger"), tap(FIRST_TX)] },
  { name: "category-picker", steps: [tab("Ledger"), tap(FIRST_TX), tap(/^Category: /)] },
  { name: "split-editor", steps: [tab("Ledger"), tap(FIRST_TX), tap(/^Split$/)] },
  {
    name: "split-person-picker",
    steps: [tab("Ledger"), tap(FIRST_TX), tap(/^Split$/), tap(/^Add (or remove )?people$/)],
  },
  { name: "review", steps: [tab("Home"), scroll(-1400), tap(/transactions to review$/)] },
  {
    name: "review-list",
    steps: [tab("Home"), scroll(-1400), tap(/transactions to review$/), tap(/^Show as list$/)],
  },
  { name: "settings", steps: [tab("Settings")] },
  { name: "settings-scrolled", steps: [tab("Settings"), scroll(1400)] },
  { name: "categories", steps: [tab("Settings"), tapScrolling(/^Categories$/)] },
  { name: "accounts", steps: [tab("Settings"), tapScrolling(/^Accounts$/)] },
  { name: "automation", steps: [tab("Settings"), tapScrolling(/^Sources & rules/)] },
  { name: "merchant-map", steps: [tab("Settings"), tapScrolling(/^Sources & rules/), tapScrolling(/^Merchant map/)] },
  { name: "email", steps: [tab("Settings"), tapScrolling(/^Sources & rules/), tapScrolling(/^Email alerts/)] },
  { name: "data", steps: [tab("Settings"), tapScrolling(/^Backup, import & export/)] },
];

// ------------------------------------------------------------------ helpers
function findAdb() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
    (process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Android", "Sdk"));
  const local = sdk && join(sdk, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb");
  return local && existsSync(local) ? local : "adb";
}
const ADB = findAdb();

function adb(args, opts = {}) {
  return execFileSync(ADB, args, { maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], ...opts });
}
const shell = (...args) => adb(["shell", ...args]).toString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Taps a tab in the bottom bar. Its label may carry a badge ("Home, 72 to review"). */
function tab(name) {
  const matcher = new RegExp(`^${name}(,|$)`);
  return {
    label: `tab ${name}`,
    depth: 0,
    run: async () => {
      const node = await waitForNode(matcher);
      shell("input", "tap", String(node.x), String(node.y));
      await sleep(SETTLE_MS);
    },
  };
}

/** Long-presses an element (opens context menus). */
function longPress(matcher) {
  return {
    label: `long-press ${matcher}`,
    depth: 1,
    run: async () => {
      const n = await waitForNode(matcher);
      shell("input", "swipe", String(n.x), String(n.y), String(n.x), String(n.y), "800");
      await sleep(SETTLE_MS);
    },
  };
}

/**
 * Finds `matcher` by scrolling, then taps it. Scrolls up first (the screen may
 * still be scrolled from an earlier shot), then down.
 */
function tapScrolling(matcher) {
  return {
    label: `tap ${matcher} (scrolling)`,
    depth: 1,
    run: async () => {
      const moves = [0, -900, -900, -900, 700, 700, 700, 700, 700, 700];
      for (const dy of moves) {
        if (dy) await scroll(dy).run();
        const hit = dumpNodes().find(
          (n) => matcher.test(n.label) && n.y > screenSize().h * 0.1 && n.y < screenSize().h * 0.85
        );
        if (hit) {
          shell("input", "tap", String(hit.x), String(hit.y));
          await sleep(SETTLE_MS);
          return;
        }
      }
      throw new Error(`No element matching ${matcher} after scrolling`);
    },
  };
}

function tap(matcher) {
  return {
    label: `tap ${matcher}`,
    // Every tap in the shot list opens one screen or sheet.
    depth: 1,
    run: async () => {
      const node = await waitForNode(matcher);
      shell("input", "tap", String(node.x), String(node.y));
      await sleep(SETTLE_MS);
    },
  };
}

async function backOut(times) {
  for (let i = 0; i < times; i++) {
    shell("input", "keyevent", "KEYCODE_BACK");
    await sleep(900);
  }
}

/** Presses Back until the tab bar is visible (closes any open screen or sheet). */
async function toTabs() {
  for (let i = 0; i < 4; i++) {
    if (dumpNodes().some((n) => /^Settings(,|$)/.test(n.label))) return;
    shell("input", "keyevent", "KEYCODE_BACK");
    await sleep(900);
  }
  throw new Error("Couldn't get back to the tab bar");
}

/** Steps the shared month (Home and Ledger) to `target`, e.g. "October 2026". */
async function ensureMonth(target) {
  const want = monthIndex(target);
  if (want === null) throw new Error(`Can't parse --month "${target}"`);
  await tab("Home").run();
  for (let i = 0; i < 36; i++) {
    const label = (await waitForNode(/^Month: /)).label.replace(/^Month: /, "");
    const have = monthIndex(label);
    if (have === null) throw new Error(`Can't parse month label "${label}"`);
    if (have === want) return;
    const arrow = await waitForNode(have > want ? /^Previous month$/ : /^Next month$/);
    shell("input", "tap", String(arrow.x), String(arrow.y));
    await sleep(700);
  }
  throw new Error(`Couldn't reach ${target}`);
}

function monthIndex(label) {
  const d = new Date(`1 ${label}`);
  return Number.isNaN(d.getTime()) ? null : d.getFullYear() * 12 + d.getMonth();
}

function scroll(dy) {
  return {
    label: `scroll ${dy}`,
    run: async () => {
      const { w, h } = screenSize();
      const x = Math.round(w / 2);
      // Positive dy scrolls the content down (finger moves up), negative up.
      const y0 = Math.round(h * (dy >= 0 ? 0.75 : 0.25));
      const y1 = Math.min(Math.round(h * 0.85), Math.max(Math.round(h * 0.15), y0 - dy));
      shell("input", "swipe", String(x), String(y0), String(x), String(y1), "400");
      await sleep(SETTLE_MS);
    },
  };
}

function wait(ms) {
  return { label: `wait ${ms}`, run: () => sleep(ms) };
}

let cachedSize;
function screenSize() {
  if (cachedSize) return cachedSize;
  const m = shell("wm", "size").match(/(\d+)x(\d+)\s*$/m);
  cachedSize = m ? { w: +m[1], h: +m[2] } : { w: 1080, h: 2400 };
  return cachedSize;
}

/** Elements on screen with their text / content-desc and centre point. */
function dumpNodes() {
  shell("uiautomator", "dump", "/sdcard/redesign-ui.xml");
  const xml = adb(["exec-out", "cat", "/sdcard/redesign-ui.xml"]).toString();
  const nodes = [];
  for (const m of xml.matchAll(/<node\b[^>]*>/g)) {
    const tag = m[0];
    const attr = (k) => (tag.match(new RegExp(`\\b${k}="([^"]*)"`)) || [])[1] ?? "";
    const b = attr("bounds").match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!b) continue;
    const [x1, y1, x2, y2] = b.slice(1).map(Number);
    if (x2 <= x1 || y2 <= y1) continue;
    const label = decode(attr("text") || attr("content-desc"));
    if (!label) continue;
    nodes.push({ label, x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) });
  }
  return nodes;
}

function decode(s) {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
}

async function waitForNode(matcher, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  let last = [];
  while (Date.now() < deadline) {
    last = dumpNodes();
    const hit = last.find((n) => matcher.test(n.label));
    if (hit) return hit;
    await sleep(500);
  }
  const seen = last.map((n) => n.label).slice(0, 25).join(" | ");
  throw new Error(`No element matching ${matcher}. On screen: ${seen}`);
}

function capture(file) {
  const png = adb(["exec-out", "screencap", "-p"]);
  writeFileSync(file, png);
}

// --------------------------------------------------------------------- main
async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--list")) {
    SHOTS.forEach((s, i) => console.log(`${String(i + 1).padStart(2, "0")} ${s.name}`));
    return;
  }
  const label = args.find((a) => !a.startsWith("--")) ?? new Date().toISOString().slice(0, 10);
  const onlyIdx = args.indexOf("--only");
  const only = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(",")) : null;
  const monthIdx = args.indexOf("--month");
  const month = monthIdx >= 0 ? args[monthIdx + 1] : DEFAULT_MONTH;

  const devices = adb(["devices"]).toString().split("\n").filter((l) => /\tdevice$/.test(l.trim()) || /\sdevice$/.test(l));
  if (devices.length === 0) throw new Error("No Android device connected (adb devices is empty).");

  const outDir = join(ROOT, "plan", "redesign", "screenshots", label);
  mkdirSync(outDir, { recursive: true });

  // Keep the screen awake, bring the app forward (no restart if it is
  // already running), and move to the month that has data.
  shell("svc", "power", "stayon", "usb");
  shell("monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1");
  await sleep(SETTLE_MS);
  await toTabs();
  await ensureMonth(month);
  console.log(`Month: ${month}`);

  let ok = 0;
  const failed = [];
  for (const [i, shot] of SHOTS.entries()) {
    if (only && !only.has(shot.name)) continue;
    const file = join(outDir, `${String(i + 1).padStart(2, "0")}-${shot.name}.png`);
    process.stdout.write(`${shot.name.padEnd(22)} `);
    let depth = 0;
    try {
      for (const step of shot.steps) {
        await step.run();
        depth += step.depth ?? 0;
      }
      capture(file);
      ok++;
      console.log("ok");
    } catch (e) {
      failed.push(shot.name);
      console.log(`FAILED: ${e.message}`);
    } finally {
      await backOut(depth);
      // If a step failed half-way, make sure the next shot starts on the tabs.
      await toTabs().catch(() => {});
    }
  }
  // Leave the app on Home.
  await toTabs().catch(() => {});
  await tab("Home").run().catch(() => {});
  shell("svc", "power", "stayon", "false");

  console.log(`\n${ok} saved to ${outDir}${failed.length ? `; failed: ${failed.join(", ")}` : ""}`);
  if (failed.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
