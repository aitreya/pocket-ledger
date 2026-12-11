import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

/**
 * Writes CSV text to the cache directory and opens the native share sheet.
 * Throws if sharing is unavailable on the device.
 */
export async function shareCSV(
  fileName: string,
  content: string
): Promise<void> {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(content);

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing isn't available on this device.");
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: "text/csv",
    dialogTitle: "Export ledger CSV",
    UTI: "public.comma-separated-values-text",
  });
}

/** Human-readable byte size: 0 B / 12 KB / 2.4 MB. */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024))
  );
  const value = bytes / Math.pow(1024, i);
  return `${i === 0 ? value : value.toFixed(1)} ${units[i]}`;
}
