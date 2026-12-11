export type TxType = "DEBIT" | "CREDIT";

export interface Profile {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: number;
}

export interface Category {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  createdAt: number;
}

export interface Tag {
  id: string;
  name: string;
  createdAt: number;
}

export type TxSource = "MANUAL" | "AUTO";

export type AccountType =
  | "SAVINGS"
  | "CURRENT"
  | "CREDIT_CARD"
  | "WALLET"
  | "OTHER";

/**
 * A lightweight account = bank (from the SMS sender) + last4. No balances; just
 * attribution. `type`/`label` are set by the user later.
 */
export interface Account {
  id: string;
  bank: string;
  /** Normalized bank for uniqueness (lowercased label). */
  bankKey: string;
  last4: string;
  type: AccountType | null;
  label: string | null;
  createdAt: number;
}

/** Slim account shape joined onto a transaction for display. */
export interface AccountRef {
  id: string;
  bank: string;
  last4: string;
  type: AccountType | null;
  label: string | null;
}

export interface Transaction {
  id: string;
  profileId: string;
  categoryId: string | null;
  amount: number;
  type: TxType;
  timestamp: number;
  note: string | null;
  createdAt: number;
  updatedAt: number;
  /** When true, kept in the ledger but left out of totals & category spend. */
  excluded: boolean;
  // Phase 2 (nullable/defaulted so Phase 1 rows are unaffected)
  source: TxSource;
  rawMessageId: string | null;
  confidence: number | null;
  accountLast4: string | null;
  accountId: string | null;
  /**
   * Split-aware spend: the portion of `amount` that was actually mine. null =
   * not split (the whole amount is mine). `amount` still reflects what left the
   * account — only the totals read this.
   */
  myShare: number | null;
  /** A CREDIT that's someone paying me back, so it isn't counted as income. */
  reimbursement: boolean;
}

/** A transaction joined with its (optional) category and its tags. */
export interface TransactionWithTags extends Transaction {
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
  account: AccountRef | null;
  tags: Tag[];
  /** How many people (besides me) this is split with — 0 when unsplit. */
  splitCount: number;
}

/** Shape the Add/Edit modal hands to create/update. Tags are by name. */
export interface TransactionInput {
  profileId: string;
  categoryId: string | null;
  amount: number;
  type: TxType;
  timestamp: number;
  note: string | null;
  tagNames: string[];
  /** Defaults to false (counts toward totals). */
  excluded?: boolean;
  /** Optional account attribution. */
  accountId?: string | null;
  /** Marks a CREDIT as a split payback rather than income. Defaults to false. */
  reimbursement?: boolean;
}

export interface MonthlyTotals {
  income: number;
  expense: number;
  net: number;
}

export interface CategorySpend {
  categoryId: string | null;
  name: string;
  color: string | null;
  icon: string | null;
  total: number;
}

export interface TagWithUsage extends Tag {
  usageCount: number;
}

// --- Splits ------------------------------------------------------------------

/** Someone you split expenses with. Local-only — no accounts, invites, or sync. */
export interface Person {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  createdAt: number;
}

export interface PersonWithStats extends Person {
  /** Open (unsettled) amount this person owes across every split. */
  outstanding: number;
  /** Number of split lines that still have something owing. */
  openCount: number;
  /** Total ever split with this person, settled or not. */
  lifetime: number;
}

/** One person's share of one transaction. */
export interface TransactionSplit {
  id: string;
  transactionId: string;
  personId: string;
  amount: number;
  /** Accumulates across partial paybacks; settled when >= amount. */
  settledAmount: number;
  /** Stamped when the line became fully settled; null while open. */
  settledAt: number | null;
  createdAt: number;
}

/** A split joined with the person it belongs to (for the split editor). */
export interface SplitWithPerson extends TransactionSplit {
  personName: string;
}

/** A split joined with its transaction (for a person's history). */
export interface SplitWithTransaction extends TransactionSplit {
  txNote: string | null;
  txAmount: number;
  txTimestamp: number;
  txCategoryName: string | null;
  txCategoryColor: string | null;
  txCategoryIcon: string | null;
}

/** How a split total is divided up. */
export type SplitMethod = "EQUAL" | "EXACT";

/** One row in the split editor — me or a person, with the share assigned. */
export interface SplitDraftEntry {
  /** null = me (stored as transactions.my_share, not a split row). */
  personId: string | null;
  name: string;
  amount: number;
}

export interface CategoryWithUsage extends Category {
  usageCount: number;
}

// --- Phase 2: ingestion ------------------------------------------------------

export type IngestionSourceId =
  | "sms-on-open"
  | "clipboard"
  | "android-sms-receiver"
  | "android-notification"
  | "ios-app-intent"
  | "email-imap";

/** Which kind of message a source produces. Drives filters, rules and dedup. */
export type Channel = "SMS" | "EMAIL" | "NOTIFICATION";

/** A parsing rule's channel; ANY runs on every channel. */
export type RuleChannel = Channel | "ANY";

export type RawMessageStatus =
  | "NEW"
  | "IGNORED"
  | "PENDING"
  | "COMMITTED"
  | "FAILED"
  /** Another message already covers this payment (see `duplicateOf`/`transactionId`). */
  | "DUPLICATE";

/** Raw captured message (staging). `body` is sacred — never edited after capture. */
export interface RawMessage {
  id: string;
  source: IngestionSourceId;
  channel: Channel;
  sender: string;
  /** Email subject (null for SMS). */
  subject: string | null;
  body: string;
  receivedAt: number;
  hash: string;
  status: RawMessageStatus;
  parsedJson: string | null;
  confidence: number | null;
  matchedRule: string | null;
  transactionId: string | null;
  /** For a DUPLICATE of a not-yet-committed message: that primary message's id. */
  duplicateOf: string | null;
  createdAt: number;
}

/**
 * UPI ID (VPA) classification — drives default routing before any rule is taught.
 * PERSONAL → Transfer, UTILITY → Bills; BUSINESS/GOVERNMENT/UNKNOWN have no
 * standalone default (they fall through to merchant routing / review).
 */
export type UpiClass =
  | "BUSINESS"
  | "PERSONAL"
  | "UTILITY"
  | "GOVERNMENT"
  | "UNKNOWN";

/** Output of the regex parser for one message. */
export interface ParsedMessage {
  amount: number | null;
  type: TxType | null;
  merchant: string | null;
  /** Phase 3: aggressively normalized merchant name for routing (first token). */
  merchantNorm: string | null;
  /** Phase 3: full VPA e.g. "swiggy@icici" (the routing key when present). */
  upiId: string | null;
  /** Phase 3: classification of `upiId`. */
  upiClass: UpiClass | null;
  accountLast4: string | null;
  ref: string | null;
  /** Timestamp parsed from the message body; null → fall back to receivedAt. */
  occurredAt: number | null;
}

export type RouteMatchType = "EXACT" | "CONTAINS" | "REGEX";
export type RouteSource = "SEED" | "LEARNED";

export interface MerchantRoute {
  id: string;
  /** Exact VPA for UPI routes (null for card/merchant routes). */
  upiId: string | null;
  matchType: RouteMatchType;
  pattern: string;
  /** Human-facing label ("Swiggy", a person's name for P2P). */
  displayName: string | null;
  categoryId: string | null;
  tagIds: string[];
  /** Classification of the route's UPI ID, if any. */
  upiClass: UpiClass | null;
  priority: number;
  source: RouteSource;
  hitCount: number;
  /** Epoch ms of the most recent match (null until first hit). */
  lastSeen: number | null;
  enabled: boolean;
  /** Free-text user annotation. */
  note: string | null;
  /** transaction_id that first created this learned route. */
  createdFrom: string | null;
}

export interface SenderAllowEntry {
  id: string;
  pattern: string;
  label: string | null;
  enabled: boolean;
  /**
   * SMS patterns match anywhere in the sender; EMAIL patterns match the whole
   * address. Missing means SMS (every entry written before email support).
   */
  channel?: Channel;
}

export type TxTypeMode = "DEBIT" | "CREDIT" | "AUTO";
export type ParsingRuleSource = "SEED" | "USER";

/**
 * A user-extensible declarative parsing rule (replaces the hard-coded regex
 * rules). The body regex uses named groups by convention — `amount`, `merchant`,
 * `last4`, `date`, `ref` — which the engine normalizes into a ParsedMessage, so
 * a rule needs no code, just data.
 */
export interface ParsingRule {
  id: string;
  label: string;
  /** Allowlist-style sender glob(s), `|`-separated (e.g. "*HDFCBK"); null = any sender. */
  senderPattern: string | null;
  /** Regex source with named groups (amount/merchant/last4/date/ref). */
  bodyPattern: string;
  flags: string;
  typeMode: TxTypeMode;
  /** Used when the pattern has no (?<merchant>) group (e.g. "HDFC CREDIT CARD PAYMENT"). */
  merchantConst: string | null;
  /** date-fns formats tried against (?<date>). */
  dateFormats: string[];
  /** Only messages of this channel are tried against the rule. */
  channel: RuleChannel;
  priority: number;
  source: ParsingRuleSource;
  enabled: boolean;
  hitCount: number;
  createdAt: number;
}
