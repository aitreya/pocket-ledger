import type { Channel, IngestionSourceId, RuleChannel } from "@/types";

/** The channel a source's messages belong to. */
export function channelOfSource(source: IngestionSourceId): Channel {
  switch (source) {
    case "email-imap":
      return "EMAIL";
    case "android-notification":
      return "NOTIFICATION";
    default:
      // SMS inbox/receiver, plus the pasted/shared-text sources, which carry
      // SMS-shaped text.
      return "SMS";
  }
}

/** True when a rule of `ruleChannel` may run on a message of `channel`. */
export function ruleAppliesTo(ruleChannel: RuleChannel, channel: Channel): boolean {
  return ruleChannel === "ANY" || ruleChannel === channel;
}
