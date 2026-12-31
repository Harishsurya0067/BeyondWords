export const VISITOR_COOKIE_NAME = "apology_session_id";

const DEFAULT_CLOSING = {
  title: process.env.CLOSING_TITLE || "Happy New Year, Truly.",
  message:
    process.env.CLOSING_MESSAGE ||
    "Thank you for reading every word and giving me one more honest chance. I promise to protect what matters, stay gentle, listen better, and show up the way you always deserved.",
  signature: process.env.CLOSING_SIGNATURE || "Always sorry, always hoping for us.",
};

export function mapConfigRows(
  rows: Array<{ key: string; value: string }>
): { title: string; message: string; signature: string } {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    title: map.get("closing_title") ?? DEFAULT_CLOSING.title,
    message: map.get("closing_message") ?? DEFAULT_CLOSING.message,
    signature: map.get("closing_signature") ?? DEFAULT_CLOSING.signature,
  };
}

export function neutralizeCsvCell(value: string): string {
  const trimmedStart = value.replace(/^[\t\r\n ]+/, "");
  const safe =
    trimmedStart.startsWith("=") ||
    trimmedStart.startsWith("+") ||
    trimmedStart.startsWith("-") ||
    trimmedStart.startsWith("@")
      ? `'${value}`
      : value;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}
