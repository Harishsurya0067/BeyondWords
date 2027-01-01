import type { AccessWindowConfigDTO } from "./types";

export const VISITOR_COOKIE_NAME = "apology_session_id";

const DEFAULT_CLOSING = {
  title: process.env.CLOSING_TITLE || "Happy New Year, Truly.",
  message:
    process.env.CLOSING_MESSAGE ||
    "Thank you for reading every word and giving me one more honest chance. I promise to protect what matters, stay gentle, listen better, and show up the way you always deserved.",
  signature: process.env.CLOSING_SIGNATURE || "Always sorry, always hoping for us.",
};

export const DEFAULT_ACCESS_WINDOW: AccessWindowConfigDTO = {
  enabled: true,
  openTime: "23:00",
  closeTime: "00:00",
  desktopOnly: true,
};

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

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

export function mapAccessWindowRows(
  rows: Array<{ key: string; value: string }>
): AccessWindowConfigDTO {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const rawEnabled = map.get("access_window_enabled");
  const rawOpen = map.get("access_open_time");
  const rawClose = map.get("access_close_time");
  const rawDesktopOnly = map.get("access_desktop_only");
  return {
    enabled:
      rawEnabled === undefined
        ? DEFAULT_ACCESS_WINDOW.enabled
        : rawEnabled === "true",
    openTime:
      rawOpen && HHMM_RE.test(rawOpen) ? rawOpen : DEFAULT_ACCESS_WINDOW.openTime,
    closeTime:
      rawClose && HHMM_RE.test(rawClose)
        ? rawClose
        : DEFAULT_ACCESS_WINDOW.closeTime,
    desktopOnly:
      rawDesktopOnly === undefined
        ? DEFAULT_ACCESS_WINDOW.desktopOnly
        : rawDesktopOnly === "true",
  };
}

export function formatTime12h(hhmm: string): string {
  if (!HHMM_RE.test(hhmm)) return hhmm;
  const [hStr, mStr] = hhmm.split(":");
  const h24 = Number(hStr);
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mStr} ${period}`;
}

export function evaluateAccessWindow(
  now: Date,
  cfg: AccessWindowConfigDTO
): { isOpen: boolean; countdownText: string } {
  if (!cfg.enabled) {
    return { isOpen: true, countdownText: "00:00:00" };
  }
  const [oh, om] = (HHMM_RE.test(cfg.openTime) ? cfg.openTime : "23:00")
    .split(":")
    .map(Number);
  const [ch, cm] = (HHMM_RE.test(cfg.closeTime) ? cfg.closeTime : "00:00")
    .split(":")
    .map(Number);

  const openMin = oh * 60 + om;
  const closeMin = ch * 60 + cm;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (openMin === closeMin) {
    return { isOpen: true, countdownText: "00:00:00" };
  }

  const isOpen =
    openMin < closeMin
      ? nowMin >= openMin && nowMin < closeMin
      : nowMin >= openMin || nowMin < closeMin;

  if (isOpen) {
    return { isOpen: true, countdownText: "00:00:00" };
  }

  const nextOpen = new Date(now);
  nextOpen.setHours(oh, om, 0, 0);
  if (nextOpen.getTime() <= now.getTime()) {
    nextOpen.setDate(nextOpen.getDate() + 1);
  }
  const diffSec = Math.max(0, Math.floor((nextOpen.getTime() - now.getTime()) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    isOpen: false,
    countdownText: `${pad(hrs)}:${pad(mins)}:${pad(secs)}`,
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
