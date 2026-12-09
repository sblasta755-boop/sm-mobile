/**
 * Small pure helpers behind the platform console's Sign-ins section: labels, the change against the previous
 * period, and what the retention window means for a chosen range. Kept apart from the screen so they are easy
 * to test. The phone app has a copy in mobile/src/src/domain/loginInsights.ts; keep the two in step.
 */

export const LOGIN_RANGES = [7, 30, 90, 365] as const;

export const EVENT_OPTIONS = [
  { value: "", label: "All events" },
  { value: "login_success", label: "Signed in" },
  { value: "login_failed", label: "Failed sign-in" },
  { value: "login_locked_rejected", label: "Refused (locked)" },
  { value: "account_locked", label: "Account locked" },
  { value: "logout", label: "Signed out" },
  { value: "refresh", label: "Session renewed" },
  { value: "refresh_reuse_detected", label: "Reused session token" },
  { value: "password_reset_requested", label: "Password reset asked" },
  { value: "password_reset_completed", label: "Password reset done" },
  { value: "otp_failed", label: "Wrong reset code" },
  { value: "impersonation_start", label: "Support session" },
] as const;

const REASON_LABELS: Record<string, string> = {
  bad_password: "Wrong password",
  unknown_email: "No such account",
  inactive: "Account not active",
  wrong_code: "Wrong code",
  otp: "By code",
  link: "By link",
  other: "Other",
};

export function eventLabel(event: string): string {
  return EVENT_OPTIONS.find((o) => o.value === event)?.label ?? event.replace(/_/g, " ");
}

export function reasonLabel(reason: string | null | undefined): string {
  if (!reason) return "";
  return REASON_LABELS[reason] ?? reason.replace(/_/g, " ");
}

/** The change from the previous period as a fraction (0.2 = up 20%). Null when there was nothing before. */
export function changeFraction(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}

/** Percentage-point movement of a rate, e.g. 0.92 vs 0.88 -> "+4 pts". "-" when either side has no data. */
export function rateChangeLabel(current: number | null, previous: number | null): string {
  if (current === null || previous === null) return "-";
  const points = Math.round((current - previous) * 100);
  return points === 0 ? "no change" : `${points > 0 ? "+" : ""}${points} pts`;
}

/** A country's name from its code ("ZA" -> "South Africa"); the code itself when the browser cannot translate it. */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The note to show when the range asked for is longer than the raw events kept; empty when it is covered. */
export function coverageNote(days: number, effectiveDays: number, retentionDays: number): string {
  if (effectiveDays >= days) return "";
  return `Showing the last ${effectiveDays} days. Detailed sign-in records are kept for ${retentionDays} days.`;
}

/** "chrome on windows" style device line for a log row. */
export function deviceLine(browser: string | null, os: string | null): string {
  return [browser, os].filter((v) => v && v !== "Other").join(" on ") || "Unknown device";
}

/** Where a sign-in came from: "Cape Town, ZA", "ZA", or "-". */
export function placeLabel(country: string | null, city: string | null): string {
  if (!country) return "-";
  return city ? `${city}, ${country}` : country;
}

/** Hours of a 7x24 heatmap as "00".."23" labels every third hour, for the axis. */
export const HOUR_TICKS = Array.from({ length: 24 }, (_, h) => (h % 3 === 0 ? String(h).padStart(2, "0") : ""));
