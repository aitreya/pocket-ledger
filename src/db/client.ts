import * as SQLite from "expo-sqlite";
import { Directory, File, Paths } from "expo-file-system";
import { migrate } from "./migrations";
import { seedIfEmpty } from "./seed";
import { seedV2 } from "./seedV2";
import { seedV3 } from "./seedV3";
import { seedParsingRules } from "./seedParsingRules";
import { seedYesBankRcs } from "./seedYesBankRcs";
import { seedSbiBank } from "./seedSbiBank";
import { seedAxisBank } from "./seedAxisBank";
import { seedBobBank } from "./seedBobBank";
import { seedKotakBank } from "./seedKotakBank";
import { seedFederalBank } from "./seedFederalBank";
import { seedPnbBank } from "./seedPnbBank";
import { seedCanaraBank } from "./seedCanaraBank";
import { seedBoiBank } from "./seedBoiBank";
import { seedIndusIndBank } from "./seedIndusIndBank";
import { seedIdfcFirstBank } from "./seedIdfcFirstBank";
import { seedUnionBank } from "./seedUnionBank";
import { seedAuBank } from "./seedAuBank";
import { seedBandhanBank } from "./seedBandhanBank";
import { seedcboiBank } from "./seedcboiBank";
import { seedcityUnionBank } from "./seedcityUnionBank";
import { seedidbiBank } from "./seedidbiBank";
import { seedIndianBank } from "./seedIndianBank";
import { seedIobBank } from "./seedIobBank";
import { seedjkBank } from "./seedjkBank";
import { seedsouthIndianBank } from "./seedsouthIndianBank";
import { seedUcoBank } from "./seedUcoBank";
import { seedAirtelBank } from "./seedAirtelBank";
import { seedDopBank } from "./seedDopBank";
import { seedIppbBank } from "./seedIppbBank";
import { seedKeralaBank } from "./seedKeralaBank";
import { seedKeralaGraminBank } from "./seedKeralaGraminBank";
import { seedNsdlBank } from "./seedNsdlBank";
import { seedOneCardBank } from "./seedOneCardBank";
import { seedSaraswatBank } from "./seedSaraswatBank";
import { seedUtkarshBank } from "./seedUtkarshBank";
import { seeddhanlaxmiBank } from "./seeddhanlaxmiBank";
import { seedequitasBank } from "./seedequitasBank";
import { seedjanaBank } from "./seedjanaBank";
import { seedjioPaymentsBank } from "./seedjioPaymentsBank";
import { seedkarnatakaBank } from "./seedkarnatakaBank";
import { seedpunjabSindBank } from "./seedpunjabSindBank";
import { seedcashfreeBank } from "./seedcashfreeBank";
import { seedCredBank } from "./seedCredBank";
import { seedjioPayBank } from "./seedjioPayBank";
import { seedJupiterBank } from "./seedJupiterBank";
import { seedJuspayBank } from "./seedJuspayBank";
import { seedlazyPayBank } from "./seedlazyPayBank";
import { seedhdfcMfBank } from "./seedhdfcMfBank";
import { seedNaviMfBank } from "./seedNaviMfBank";

export const DB_NAME = "ledger.db";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Returns the singleton database connection, initializing it on first call:
 * opens the file, sets pragmas (WAL + FK enforcement), runs migrations, and
 * seeds defaults on a fresh DB. Every caller awaits the same promise.
 */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = init().catch((err) => {
      // Reset so a later call can retry rather than caching the failure forever.
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

/**
 * Best-effort on-disk size of the database (main file + WAL + SHM), in bytes.
 * Returns 0 if the files can't be located. Used only for the Settings summary.
 */
export function getDatabaseSizeBytes(): number {
  try {
    const dir = new Directory(Paths.document, "SQLite");
    let total = 0;
    for (const name of [DB_NAME, `${DB_NAME}-wal`, `${DB_NAME}-shm`]) {
      const f = new File(dir, name);
      if (f.exists) total += f.size;
    }
    return total;
  } catch {
    return 0;
  }
}

async function init(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await prepareDb(db);
  return db;
}

/**
 * Pragmas + migrations + every seed step. Runs on boot, and again after a
 * backup restore replaces the database contents in place — an older backup is
 * migrated up and gets exactly the seed retrofits its `seed:*:done` flags say
 * it's missing. Every step is idempotent.
 */
export async function prepareDb(db: SQLite.SQLiteDatabase): Promise<void> {
  // Must run outside a transaction and on every fresh connection.
  await db.execAsync("PRAGMA journal_mode = WAL;");
  await db.execAsync("PRAGMA foreign_keys = ON;");
  await migrate(db);
  await seedIfEmpty(db); // v1: default profile + categories
  await seedV2(db); // v2: merchant routes + sender allowlist (needs categories)
  await seedV3(db); // v6: Transfer category + UPI exact routes (needs v6 columns)
  await seedParsingRules(db); // v4: built-in declarative parsing rules
  await seedYesBankRcs(db); // retrofit: YES Bank RCS card-spend sender + rule
  await seedSbiBank(db); // retrofit: SBI senders + rules
  await seedAxisBank(db); // retrofit: Axis Bank senders + rules
  await seedBobBank(db); // retrofit: Bank of Baroda senders + rules
  await seedKotakBank(db); // retrofit: Kotak Bank senders + rules
  await seedFederalBank(db); // retrofit: Federal Bank senders + rules
  await seedPnbBank(db); // retrofit: Punjab National Bank senders + rules
  await seedCanaraBank(db); // retrofit: Canara Bank senders + rules
  await seedBoiBank(db); // retrofit: Bank of India senders + rules
  await seedIndusIndBank(db); // retrofit: IndusInd Bank senders + rules
  await seedIdfcFirstBank(db); // retrofit: IDFC First Bank senders + rules
  await seedUnionBank(db); // retrofit: Union Bank of India senders + rules
  await seedAuBank(db); // retrofit: AU Small Finance Bank senders + rules
  await seedBandhanBank(db); // retrofit: Bandhan Bank senders + rules
  await seedcboiBank(db); // retrofit: Central Bank of India senders + rules
  await seedcityUnionBank(db); // retrofit: City Union Bank senders + rules
  await seedidbiBank(db); // retrofit: IDBI Bank senders + rules
  await seedIndianBank(db); // retrofit: Indian Bank senders + rules
  await seedIobBank(db); // retrofit: Indian Overseas Bank senders + rules
  await seedjkBank(db); // retrofit: Jammu & Kashmir Bank senders + rules
  await seedsouthIndianBank(db); // retrofit: South Indian Bank senders + rules
  await seedUcoBank(db); // retrofit: UCO Bank senders + rules
  await seedAirtelBank(db); // retrofit: Airtel Payments Bank senders + rules
  await seedDopBank(db); // retrofit: India Post (DOP) senders + rules
  await seedIppbBank(db); // retrofit: India Post Payments Bank senders + rules
  await seedKeralaBank(db); // retrofit: Kerala Bank senders + rules
  await seedKeralaGraminBank(db); // retrofit: Kerala Gramin Bank senders + rules
  await seedNsdlBank(db); // retrofit: NSDL Payments Bank senders + rules
  await seedOneCardBank(db); // retrofit: OneCard senders + rules
  await seedSaraswatBank(db); // retrofit: Saraswat Bank senders + rules
  await seedUtkarshBank(db); // retrofit: Utkarsh Small Finance Bank senders + rules
  await seeddhanlaxmiBank(db); // retrofit: Dhanlaxmi Bank senders + rules
  await seedequitasBank(db); // retrofit: Equitas Small Finance Bank senders + rules
  await seedjanaBank(db); // retrofit: Jana Small Finance Bank senders + rules
  await seedjioPaymentsBank(db); // retrofit: Jio Payments Bank senders + rules
  await seedkarnatakaBank(db); // retrofit: Karnataka Bank senders + rules
  await seedpunjabSindBank(db); // retrofit: Punjab & Sind Bank senders + rules
  await seedcashfreeBank(db); // retrofit: Cashfree senders + rules
  await seedCredBank(db); // retrofit: CRED senders + rules
  await seedjioPayBank(db); // retrofit: JioPay senders + rules
  await seedJupiterBank(db); // retrofit: Jupiter senders + rules
  await seedJuspayBank(db); // retrofit: Juspay senders + rules
  await seedlazyPayBank(db); // retrofit: LazyPay senders + rules
  await seedhdfcMfBank(db); // retrofit: HDFC Mutual Fund senders + rules
  await seedNaviMfBank(db); // retrofit: Navi Mutual Fund senders + rules
}
