import * as Crypto from "expo-crypto";

/** Stable UUID v4 primary key. */
export function newId(): string {
  return Crypto.randomUUID();
}
