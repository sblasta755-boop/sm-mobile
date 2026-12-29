// The web app's version is lib/smartclean/reservations.ts.
/** Table reservations: types and small helpers. Staff screens say "Reservations"; guests see "Book a table". */

export type ReservationStatus =
  | "requested"
  | "confirmed"
  | "arrived"
  | "completed"
  | "declined"
  | "cancelled"
  | "no_show"
  | "quoted"
  | "expired";

export type ReservationAction =
  "approve" | "decline" | "arrive" | "complete" | "no_show" | "cancel";

export const RESERVATION_STATUS: Record<ReservationStatus, string> = {
  requested: "Waiting for approval",
  confirmed: "Confirmed",
  arrived: "Arrived",
  completed: "Finished",
  declined: "Declined",
  cancelled: "Cancelled",
  no_show: "Did not arrive",
  quoted: "Quote sent",
  expired: "Lapsed",
};

export type VenueNeed = "music" | "catering" | "equipment";

export const VENUE_NEEDS: Record<VenueNeed, string> = {
  music: "Music",
  catering: "Catering",
  equipment: "Equipment",
};

export interface VenueQuote {
  hireFeeCents: number;
  minSpendCents: number;
  depositCents: number;
  message: string;
  validUntil?: string;
}

/** What the venue switched on for one space. 0 means not set. */
export interface VenueSpaceChoice {
  key: string;
  capacity: number;
  hireFeeCents: number;
  minSpendCents: number;
  depositCents: number;
}

export interface VenueSpace {
  key: string;
  name: string;
  seats: number;
}

export interface VenueFields {
  space: string;
  date: string;
  start: string;
  end: string;
  party: number;
  name: string;
  phone: string;
  email: string;
  occasion: string;
  needs: VenueNeed[];
  notes: string;
  clientToken: string;
}

export interface Reservation {
  id: string;
  siteId: string;
  reference: string;
  status: ReservationStatus;
  source: "public" | "staff";
  startsAt: string;
  endsAt: string;
  date: string;
  time: string;
  party: number;
  name: string;
  phone: string;
  email: string;
  occasion: string;
  notes: string;
  reason: string;
  reminded: boolean;
  reconfirmed: boolean;
  /** Whose personal link the guest used, if any. */
  via: string | null;
  preorder: Preorder | null;
  /** What the guest said when running late. */
  lateMinutes: number;
  kind: "table" | "venue";
  /** "site", "floor:<name>" or "room:<id>". */
  space: string;
  spaceName: string;
  needs: VenueNeed[];
  quote: VenueQuote | null;
  /** How the deposit was paid, if it was. */
  depositPaid: string | null;
  /** A venue request whose email address the guest has not confirmed yet. */
  unverified: boolean;
  /** The guest's details have been removed. */
  erased: boolean;
  endTime: string;
  tables: { id: string; name: string }[];
}

export type PreorderState =
  "waiting" | "needs_approval" | "held" | "sent" | "ready" | "on_bill" | "paid" | "cancelled";

export const PREORDER_STATE: Record<PreorderState, string> = {
  waiting: "Not in the kitchen yet",
  needs_approval: "Needs approval",
  held: "Held back",
  sent: "In the kitchen",
  ready: "Food ready",
  on_bill: "On the table's bill",
  paid: "Paid",
  cancelled: "Cancelled",
};

export interface Preorder {
  state: PreorderState;
  totalCents: number;
  paidMethod: string | null;
  lines: { name: string; quantity: number; note: string; options: string[] }[];
}

export type PreorderAction = "approve" | "send" | "hold" | "release" | "paid";

/** What staff may do with a booking's food, in the order the buttons show. */
export function preorderActionsFor(booking: Reservation): PreorderAction[] {
  const food = booking.preorder;
  if (!food) return [];
  const open = ["requested", "confirmed", "arrived"].includes(booking.status);
  const out: PreorderAction[] = [];
  if (open && food.state === "needs_approval") out.push("approve");
  if (open && booking.status !== "requested") {
    if (["waiting", "needs_approval", "held"].includes(food.state)) out.push("send");
  }
  if (open && food.state === "waiting") out.push("hold");
  if (open && food.state === "held") out.push("release");
  if (
    ["arrived", "completed"].includes(booking.status) &&
    !["on_bill", "paid", "cancelled"].includes(food.state)
  )
    out.push("paid");
  return out;
}

export const PREORDER_ACTION_LABEL: Record<PreorderAction, string> = {
  approve: "Approve food",
  send: "Send to kitchen now",
  hold: "Hold until they arrive",
  release: "Release hold",
  paid: "Mark food paid",
};

export interface ReservationDay {
  items: Reservation[];
  covers: number;
  awaitingApproval: number;
}

export interface ReservationConfig {
  firstSeating: string;
  lastSeating: string;
  slotMinutes: number;
  smallMinutes: number;
  mediumMinutes: number;
  largeMinutes: number;
  bufferMinutes: number;
  maxParty: number;
  approvalFrom: number;
  advanceDays: number;
  noticeMinutes: number;
  reminderHours: number;
  graceMinutes: number;
  policyText: string;
  preorderEnabled: boolean;
  preorderKitchen: "before" | "arrival";
  preorderLeadMinutes: number;
  preorderCutoffMinutes: number;
  preorderApprovalFromCents: number;
  venueEnabled: boolean;
  venueSpaces: VenueSpaceChoice[];
  venueNoticeDays: number;
  venueAdvanceDays: number;
  venueQuoteDays: number;
  venueBufferMinutes: number;
  waitlistEnabled: boolean;
  waitlistOfferMinutes: number;
  /** "YYYY-MM-DD" dates with no online booking. */
  blockedDates: string[];
  notifyNewBookings: boolean;
  keepDetailsDays: number;
}

export interface ReservationTableSetting {
  id: string;
  name: string;
  floor: string;
  bookable: boolean;
  seats: number;
  capacity: number | null;
  minParty: number;
}

export interface ReservationSettings {
  siteId: string;
  canManage: boolean;
  onlineEnabled: boolean;
  url: string | null;
  /** A "Book a table" button for the venue's own website. */
  buttonHtml: string | null;
  config: ReservationConfig;
  tables: ReservationTableSetting[];
  /** Every space that could be offered for a function. */
  spaces: VenueSpace[];
}

export interface ReservationFreeTable {
  id: string;
  name: string;
  floor: string;
  seats: number;
  free: boolean;
}

export interface NewStaffReservation {
  siteId: string;
  date: string;
  time: string;
  party: number;
  tableIds: string[];
  name: string;
  phone: string;
  email: string;
  occasion: string;
  notes: string;
  arrived: boolean;
  clientToken: string;
}

export const newClientToken = () =>
  (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  ).slice(0, 60);

export const peopleText = (party: number) =>
  `${party} ${party === 1 ? "person" : "people"}`;

/** "Friday 8 January" from "2027-01-08", read as a calendar date in any time zone. */
export function bookingDayText(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** Today at the venue (UTC+2), as "YYYY-MM-DD". */
export function venueToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 2 * 3600_000).toISOString().slice(0, 10);
}

/** The venue's clock now, rounded down to five minutes, for a walk-in. */
export function venueTimeNow(now: Date = new Date()): string {
  const local = new Date(now.getTime() + 2 * 3600_000)
    .toISOString()
    .slice(11, 16);
  const [h, m] = local.split(":").map(Number);
  return `${String(h).padStart(2, "0")}:${String(m - (m % 5)).padStart(2, "0")}`;
}

export function shiftDay(day: string, by: number): string {
  const moment = new Date(`${day}T12:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + by);
  return moment.toISOString().slice(0, 10);
}

/** What may be done next with a booking, in the order the buttons show. */
export function actionsFor(
  booking: Reservation,
  now: Date = new Date(),
): ReservationAction[] {
  if (booking.status === "requested" || booking.status === "quoted") return ["approve", "decline", "cancel"];
  if (booking.status === "arrived") return ["complete"];
  // A guest marked as missed can still turn up the same day.
  if (booking.status === "no_show") {
    return now.getTime() - new Date(booking.startsAt).getTime() < 12 * 3600_000
      ? ["arrive"]
      : [];
  }
  if (booking.status !== "confirmed") return [];
  return new Date(booking.startsAt) <= now
    ? ["arrive", "no_show", "cancel"]
    : ["arrive", "cancel"];
}

/** The money in a quote or a space's prices, as short lines. */
export const venueMoney = (
  quote: { hireFeeCents: number; minSpendCents: number; depositCents: number },
  format: (cents: number) => string,
): string[] =>
  (
    [
      ["Hire fee", quote.hireFeeCents],
      ["Minimum spend", quote.minSpendCents],
      ["Deposit", quote.depositCents],
    ] as const
  )
    .filter(([, cents]) => cents > 0)
    .map(([label, cents]) => `${label} ${format(cents)}`);

export const ACTION_LABEL: Record<ReservationAction, string> = {
  approve: "Approve",
  decline: "Decline",
  arrive: "Arrived",
  complete: "Finish",
  no_show: "Did not arrive",
  cancel: "Cancel booking",
};

export type FloorTableState = "free" | "reserved" | "seated" | "unavailable";

export const FLOOR_STATE: Record<FloorTableState, string> = {
  free: "Free",
  reserved: "Reserved",
  seated: "Seated",
  unavailable: "Not bookable",
};

export interface ReservationFloor {
  tables: {
    id: string;
    name: string;
    floor: string;
    seats: number;
    state: FloorTableState;
    booking: Reservation | null;
  }[];
  rooms: {
    id: string;
    name: string;
    type: string;
    floor: string;
    layout: Record<string, unknown>;
  }[];
  floors: {
    id: string;
    name: string;
    planImage: { filePath: string; width: number; height: number } | null;
  }[];
}

export interface LinkFigures {
  made: number;
  arrived: number;
  counted: number;
  /** Null when this person earns no points for bookings. */
  points: number | null;
}

export interface MyBookingLinks {
  links: { siteId: string; siteName: string; url: string | null }[];
  pointsEach: number | null;
  venuePointsEach: number | null;
  month: LinkFigures;
  total: LinkFigures;
}

export interface ReferredBooking {
  id: string;
  reference: string;
  referrerId: string;
  referrerName: string;
  date: string;
  time: string;
  name: string;
  phone: string;
  party: number;
  counted: boolean;
  /** Why it does not count; empty when it does. */
  note: string;
  repeatGuest: boolean;
  struck: boolean;
  struckReason: string;
}

export interface ReferralReport {
  from: string;
  to: string;
  people: {
    userId: string;
    name: string;
    made: number;
    arrived: number;
    counted: number;
  }[];
  bookings: ReferredBooking[];
}

export const REFERRAL_HEADER = [
  "Staff member",
  "Date",
  "Time",
  "Guest",
  "Phone",
  "People",
  "Reference",
  "Counted",
  "Note",
];

export const referralRows = (
  bookings: ReferredBooking[],
): (string | number)[][] =>
  bookings.map((b) => [
    b.referrerName,
    b.date,
    b.time,
    b.name,
    b.phone,
    b.party,
    b.reference,
    b.counted ? "Yes" : "No",
    [b.note, b.struckReason, b.repeatGuest ? "Repeat guest" : ""]
      .filter(Boolean)
      .join(". "),
  ]);

export interface WaitlistEntry {
  id: string;
  date: string;
  time: string;
  party: number;
  name: string;
  phone: string;
  status: "waiting" | "offered";
}

export interface GuestHistory {
  visits: number;
  noShows: number;
  cancellations: number;
  lastVisit: string | null;
  favouriteTable: string | null;
  usual: { name: string; quantity: number }[];
}

export interface ReservationAnalytics {
  from: string;
  to: string;
  totals: {
    bookings: number;
    covers: number;
    visited: number;
    noShows: number;
    cancelled: number;
    noShowPercent: number;
    online: number;
    venueBookings: number;
    preorders: number;
    preorderCents: number;
    waitlisted: number;
    waitlistBooked: number;
  };
  byTime: { label: string; bookings: number; covers: number }[];
  byDay: { label: string; bookings: number; covers: number }[];
  links: { name: string; made: number; arrived: number; counted: number }[];
}

/** The totals of a period as label and value, shared by the screen and the export. */
export function analyticsTotals(
  data: ReservationAnalytics,
  format: (cents: number) => string,
): [string, string][] {
  const t = data.totals;
  return [
    ["Bookings", String(t.bookings)],
    ["People", String(t.covers)],
    ["Arrived", String(t.visited)],
    ["Did not arrive", `${t.noShows} (${t.noShowPercent}%)`],
    ["Cancelled", String(t.cancelled)],
    ["Booked online", String(t.online)],
    ["Venue bookings", String(t.venueBookings)],
    ["Food orders", String(t.preorders)],
    ["Food ordered ahead", format(t.preorderCents)],
    ["Joined the waiting list", String(t.waitlisted)],
    ["Booked from the list", String(t.waitlistBooked)],
  ];
}

export interface ReservationCalendar {
  days: { date: string; bookings: number; covers: number; waiting: number }[];
  /** Dates closed to online booking. */
  closed: string[];
}

/** The seven days, Monday first, of the week a day falls in. */
export function weekOf(day: string): string[] {
  const back = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDay(day, i - back));
}
