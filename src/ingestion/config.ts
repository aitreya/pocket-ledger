import { kvGetBool, kvSetBool } from "@/dao/kv";
import type { IngestionSourceId } from "@/types";
import { isEmailConfigured } from "./email/account";

export const AUTOMATION_KEYS = {
  enabled: "automation:enabled",
  needApproval: "automation:needApproval",
} as const;

/** Master automation toggle. Off by default — the user opts in (and grants SMS). */
export async function isAutomationEnabled(): Promise<boolean> {
  return kvGetBool(AUTOMATION_KEYS.enabled, false);
}
export async function setAutomationEnabled(value: boolean): Promise<void> {
  await kvSetBool(AUTOMATION_KEYS.enabled, value);
}

/**
 * "Need approval" — when ON (default), every parsed SMS goes to the Review Popup
 * before it touches the ledger. When OFF, transactions carrying all required
 * fields (name, amount, debit/credit) auto-commit; anything incomplete still
 * routes to review. Default ON preserves the safe "nothing auto-commits" stance.
 */
export async function isNeedApprovalEnabled(): Promise<boolean> {
  return kvGetBool(AUTOMATION_KEYS.needApproval, true);
}
export async function setNeedApprovalEnabled(value: boolean): Promise<void> {
  await kvSetBool(AUTOMATION_KEYS.needApproval, value);
}

/**
 * Pull sources behind the master toggle: SMS always, email once an account is
 * connected and sync isn't paused by a rejected password.
 */
export async function isSourceEnabled(id: IngestionSourceId): Promise<boolean> {
  if (!(await isAutomationEnabled())) return false;
  if (id === "sms-on-open") return true;
  if (id === "email-imap") return isEmailConfigured();
  return false;
}
