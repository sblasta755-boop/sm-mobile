import { formatMoney } from "./payment";

/** Money from the server arrives in minor units (cents). */
export const minorToMoney = (minor: number, currency = "ZAR") => formatMoney(minor, currency);

/** 0.4231 becomes "42%"; a missing or bad rate is "0%". */
export const percent = (rate: number) => `${Math.round((Number.isFinite(rate) ? rate : 0) * 100)}%`;

/** The summary lines at the top of the Clients screen: label and value, in reading order. */
export function summaryLines(
  stats: {
    currency: string;
    growth: { total: number; newThisWeek: number; returning: number; active: number; lapsed: number; lapsedAfterDays: number };
    engagement: { visits: number; averageVisits: number; gamesEntered: number };
    marketing: { optedIn: number; optInRate: number };
    spend: { totalMinor: number; averagePerVisitMinor: number };
  },
): { label: string; value: string }[] {
  return [
    { label: "Clients", value: String(stats.growth.total) },
    { label: "New this week", value: String(stats.growth.newThisWeek) },
    { label: "Returning (2+ visits)", value: String(stats.growth.returning) },
    { label: "Active", value: String(stats.growth.active) },
    { label: `Lapsed (${stats.growth.lapsedAfterDays}+ days)`, value: String(stats.growth.lapsed) },
    { label: "Visits", value: String(stats.engagement.visits) },
    { label: "Visits per client", value: String(stats.engagement.averageVisits) },
    { label: "Games entered", value: String(stats.engagement.gamesEntered) },
    { label: "Agreed to marketing", value: `${stats.marketing.optedIn} (${percent(stats.marketing.optInRate)})` },
    { label: "Total spend", value: minorToMoney(stats.spend.totalMinor, stats.currency) },
    { label: "Spend per visit", value: minorToMoney(stats.spend.averagePerVisitMinor, stats.currency) },
  ];
}
