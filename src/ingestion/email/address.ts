/**
 * The bare, lowercased address from a From header: `slice
 * <noreply@slice.bank.in>` → `noreply@slice.bank.in`. Email allowlist patterns
 * and rule sender patterns are matched against this, never the display name,
 * which anyone can set.
 */
export function senderAddress(from: string): string {
  const angled = from.match(/<([^<>\s]+@[^<>\s]+)>/);
  if (angled) return angled[1].toLowerCase();
  const bare = from.match(/[^\s<>"',;]+@[^\s<>"',;]+/);
  return (bare ? bare[0] : from).trim().toLowerCase();
}
