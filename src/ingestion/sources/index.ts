import { ingestionEngine } from "../engine";
import { emailImapSource } from "./emailImap";
import { smsOnOpenSource } from "./smsOnOpen";

let registered = false;

/** Registers Phase 2 pull sources once at app init (idempotent). */
export function registerIngestionSources(): void {
  if (registered) return;
  registered = true;
  ingestionEngine.register(smsOnOpenSource);
  // After SMS, so a network-bound email sync never delays SMS staging.
  ingestionEngine.register(emailImapSource);
  // Phase 4 (real-time push) registers its sources here too — no pipeline changes.
}
