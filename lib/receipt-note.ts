/** Owner-written note printed on every receipt; blank means no note box. */

export const RECEIPT_NOTE_KEY = "receipt_note";
export const RECEIPT_NOTE_MAX = 600;

export function receiptNote(settings: Record<string, string | undefined>): string {
  return String(settings[RECEIPT_NOTE_KEY] ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/^\n+|\n+$/g, "")
    .slice(0, RECEIPT_NOTE_MAX);
}
