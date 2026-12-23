/** Delivery module types and small helpers. Own file: nothing here is shared with table service or any other module. Mirrors the web app's lib/smartclean/delivery.ts. */

export type DeliveryStatus =
  "new" | "assigned" | "picked_up" | "arrived" | "delivered" | "failed" | "cancelled";
export type ProofMode = "code" | "photo" | "either";

export const STATUS_LABEL: Record<DeliveryStatus, string> = {
  new: "Needs a rider",
  assigned: "Assigned",
  picked_up: "On the way",
  arrived: "At the door",
  delivered: "Delivered",
  failed: "Not delivered",
  cancelled: "Cancelled",
};

export const OPEN_STATUSES: DeliveryStatus[] = ["new", "assigned", "picked_up", "arrived"];

export interface DeliveryConfig {
  proofMode: ProofMode;
  cashAllowed: boolean;
  maxOpenPerRider: number;
  /** Days a rider's route is kept after a delivery (1 to 90). */
  locationDays: number;
}

export interface DeliveryMe {
  canDispatch: boolean;
  isRider: boolean;
  canManage: boolean;
  canChooseRoles: boolean;
  /** A manager or owner who may also deliver, and whether they have switched "I'm delivering now" on. */
  canRide: boolean;
  ridingNow: boolean;
  /** Open to job offers now: a dedicated rider's own switch, or "I'm delivering now" for a manager who rides. */
  available: boolean;
  /** The rider has allowed location sharing in the current wording. */
  locationConsented: boolean;
  shareWhileAvailable: boolean;
  config: DeliveryConfig;
}

export interface DeliveryManager {
  id: string;
  name: string;
  role: string;
  canRide: boolean;
}

export interface DeliveryRoles {
  configured: boolean;
  roles: { key: string; label: string; on: boolean }[];
}

export interface DeliveryRider {
  id: string;
  name: string;
  openJobs: number;
  /** A manager or owner who also rides: listed after the dedicated riders. */
  alsoRides: boolean;
  ridingNow: boolean;
}

export interface DeliveryPlace {
  name: string;
  address: string;
  contact: string;
  notes?: string;
}

export interface DeliveryEventRow {
  id: string;
  kind: string;
  actorId: string | null;
  actorName: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

export interface Delivery {
  id: string;
  /** The trip this job is on, when it is on one. */
  run?: { id: string; position: number; of: number; riderName: string; state: "planned" | "out" | "done" } | null;
  /** For a dispatcher, on a job waiting for a rider: who it is offered to, or that nobody took it. */
  offerNote?: string;
  siteId: string | null;
  siteName: string;
  sourceKind: string;
  sourceId: string | null;
  reference: string;
  itemsSummary: string;
  note: string;
  pickup: DeliveryPlace;
  dropoff: DeliveryPlace;
  status: DeliveryStatus;
  riderId: string | null;
  riderName: string;
  attempt: number;
  feeCents: number;
  /** What this trip paid its rider (0 unless on per-trip pay) and whether it has been settled. */
  riderPayCents: number;
  settled: boolean;
  tipCents: number;
  cashDueCents: number;
  cashCollectedCents: number | null;
  failureReason: string;
  dropoffPoint: { lat: number; lng: number } | null;
  distanceM: number | null;
  routeSource: string | null;
  outsideArea: boolean;
  proofPhoto: string | null;
  trackingToken: string;
  /** The full address of the customer tracking page. */
  trackingUrl: string;
  createdBy: string | null;
  createdAt: string;
  assignedAt: string | null;
  pickedUpAt: string | null;
  arrivedAt: string | null;
  deliveredAt: string | null;
  closedAt: string | null;
  /** Only on the detail read, and only for dispatchers. */
  proofCode?: string;
  events?: DeliveryEventRow[];
}

export interface DeliveryList {
  deliveries: Delivery[];
  counts: Partial<Record<DeliveryStatus, number>>;
}

export interface DeliveryInput {
  siteId: string | null;
  reference: string;
  itemsSummary: string;
  note: string;
  pickupName: string;
  pickupAddress: string;
  pickupContact: string;
  dropoffName: string;
  dropoffAddress: string;
  dropoffContact: string;
  dropoffNotes: string;
  feeCents: number;
  cashDueCents: number;
  /** What the site's fee rule suggested, so a change by the dispatcher is recorded. */
  suggestedFeeCents?: number;
  /** The confirmed pin. The server works out the distance itself. */
  dropoffLat?: number;
  dropoffLng?: number;
  riderId: string | null;
  requestId: string;
}

export interface DeliveryStatusInput {
  status: Exclude<DeliveryStatus, "assigned">;
  code?: string;
  photoUrl?: string;
  cashCollectedCents?: number;
  tipCents?: number;
  reason?: string;
}

/** What the customer's tracking page shows. */
export interface DeliveryPublic {
  /** Whether the customer is told "your rider" or the owner is named as bringing it. */
  driverIs: "rider" | "owner";
  orgName: string;
  siteName: string;
  reference: string;
  status: DeliveryStatus;
  dropoffName: string;
  dropoffAddress: string;
  riderFirstName: string;
  code: string | null;
  cashDueCents: number;
  failureReason: string;
  steps: { kind: string; at: string }[];
  createdAt: string;
  deliveredAt: string | null;
}

/** The next step a rider can take from here, with the button words. */
export function riderNext(
  status: DeliveryStatus,
): { to: "picked_up" | "arrived" | "delivered"; label: string } | null {
  if (status === "assigned") return { to: "picked_up", label: "Picked up" };
  if (status === "picked_up") return { to: "arrived", label: "I have arrived" };
  if (status === "arrived") return { to: "delivered", label: "Delivered" };
  return null;
}

/** How long ago, in plain words. */
export function since(iso: string | null, now = Date.now()): string {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${minutes % 60} min ago`;
  return new Date(iso).toLocaleDateString();
}

export const EVENT_LABEL: Record<string, string> = {
  created: "Created",
  assigned: "Given to a rider",
  reassigned: "Given to another rider",
  unassigned: "Taken off the rider",
  declined: "Rider declined",
  picked_up: "Picked up",
  arrived: "Arrived",
  delivered: "Delivered",
  failed: "Not delivered",
  cancelled: "Cancelled",
  retry: "Tried again",
  food_ready: "Kitchen: food ready",
  offered: "Offered to a rider",
  offer_accepted: "Rider accepted the offer",
  offer_declined: "Rider said no to the offer",
  offer_expired: "Offer was not answered",
  no_rider: "No rider took it",
  stuck_new: "Waiting a long time for a rider",
  stuck_assigned: "Not picked up in time",
  run_joined: "Added to a trip",
  run_left: "Taken off the trip",
  run_stale: "The trip has been out a long time",
};

/** Rands typed by a person to whole cents; blank or nonsense is 0. */
export function toCents(text: string): number {
  const n = Number(text.replace(",", ".").trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

export const newRequestId = () =>
  `dl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// ---- Per-site delivery settings: where, when and for how much ----

export type FeeKind = "flat" | "bands";
export interface FeeBand {
  upToM: number;
  feeCents: number;
}
export interface FeeRule {
  kind: FeeKind;
  feeCents?: number;
  bands?: FeeBand[];
  freeOverCents?: number;
}
export interface SiteArea {
  centre: { lat: number; lng: number };
  radiusM: number;
}
export type DeliveryDay = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export const DELIVERY_DAYS: { key: DeliveryDay; label: string }[] = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
];
export type DeliveryHours = Partial<Record<DeliveryDay, [string, string][]>>;

export interface SiteDeliverySettings {
  siteId: string;
  siteName: string;
  configured: boolean;
  enabled: boolean;
  hours: DeliveryHours;
  area: SiteArea | null;
  feeRule: FeeRule | Record<string, never>;
  minBasketCents: number;
  prepMinutes: number;
  /** Stored for later slices; not shown or used yet. */
  extra: Record<string, unknown>;
  /** The site's own location, if it has one, for the area's default centre. */
  sitePoint: { lat: number; lng: number } | null;
  /** The public ordering link, once the site first takes orders. */
  orderSlug: string | null;
  orderUrl: string | null;
  /** Table service is on for the organisation, so delivery can be linked to its kitchen. */
  tableServiceOn: boolean;
  /** Dated exceptions: not delivering, other hours, or the stall is somewhere else that day. */
  days: SpecialDay[];
  /** What today is for this site, worked out by the server. */
  today: TodayView;
  /** Per-trip pay for riders, in the fee-rule shape; empty means none. */
  riderPayRule: FeeRule | Record<string, never>;
  /** Which kind of distance people are getting, and when the routing server last failed. */
  routing: RoutingStatus;
}

export interface DeliveryQuote {
  configured: boolean;
  feeCents: number;
  outsideArea: boolean;
  belowMinimum: boolean;
  reason: string;
  distanceM: number | null;
  seconds: number | null;
  /** "road" when a routing server measured it, "estimate" when it was worked out in a straight line. */
  routeSource?: string | null;
}

/** Cents as a plain amount for an input box: 3500 -> "35.00"; 0 -> "". */
export const centsToInput = (cents: number): string => (cents > 0 ? (cents / 100).toFixed(2) : "");

/** Rands for display: 3500 -> "R35.00". */
export const randsText = (cents: number): string => `R${(cents / 100).toFixed(2)}`;

export interface FeeDraft {
  kind: FeeKind;
  flat: string;
  bands: { km: string; fee: string }[];
  freeOver: string;
}

export const emptyFeeDraft = (): FeeDraft => ({
  kind: "flat",
  flat: "",
  bands: [{ km: "", fee: "" }],
  freeOver: "",
});

export function feeDraftFromRule(rule: FeeRule | Record<string, never>): FeeDraft {
  const r = rule as FeeRule;
  if (!r.kind) return emptyFeeDraft();
  return {
    kind: r.kind,
    flat: centsToInput(r.feeCents ?? 0),
    bands: r.bands?.length
      ? r.bands.map((b) => ({ km: String(b.upToM / 1000), fee: centsToInput(b.feeCents) }))
      : [{ km: "", fee: "" }],
    freeOver: centsToInput(r.freeOverCents ?? 0),
  };
}

/** The problem with a fee draft, in plain words, or null when it can be saved. `radiusM` is the delivery radius. */
export function feeDraftProblem(draft: FeeDraft, radiusM: number | null): string | null {
  if (draft.kind === "flat") {
    return draft.flat.trim() === "" ? "Enter the delivery fee" : null;
  }
  let last = 0;
  for (const band of draft.bands) {
    const km = Number(band.km.replace(",", "."));
    if (!Number.isFinite(km) || km <= 0) return "Each band needs a distance in km";
    if (band.fee.trim() === "") return "Each band needs a fee";
    const metres = Math.round(km * 1000);
    if (metres <= last) return "Band distances must get longer each time";
    last = metres;
  }
  if (radiusM !== null && last > radiusM) return "The last band goes past the delivery radius";
  return null;
}

export function feeRuleFromDraft(draft: FeeDraft): FeeRule {
  const rule: FeeRule =
    draft.kind === "flat"
      ? { kind: "flat", feeCents: toCents(draft.flat) }
      : {
          kind: "bands",
          bands: draft.bands.map((b) => ({
            upToM: Math.round(Number(b.km.replace(",", ".")) * 1000),
            feeCents: toCents(b.fee),
          })),
        };
  const free = toCents(draft.freeOver);
  if (free > 0) rule.freeOverCents = free;
  return rule;
}

/** One line saying what a fee rule does, for the review step and the settings list. */
export function describeRule(rule: FeeRule | Record<string, never>): string {
  const r = rule as FeeRule;
  if (!r.kind) return "Not set";
  const base =
    r.kind === "flat"
      ? `${randsText(r.feeCents ?? 0)} flat`
      : (r.bands ?? [])
          .map((b) => `up to ${b.upToM / 1000} km ${randsText(b.feeCents)}`)
          .join(", ");
  return r.freeOverCents ? `${base}; free over ${randsText(r.freeOverCents)}` : base;
}

export const radiusText = (m: number): string => `${m >= 1000 ? `${m / 1000} km` : `${m} m`}`;

/** Parses a latitude or longitude typed by a person; null when it is not a number in range. */
export function parseCoordinate(text: string, limit: 90 | 180): number | null {
  const n = Number(text.replace(",", ".").trim());
  return text.trim() !== "" && Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

/** Whether a day's opening window list is valid: open before close, HH:MM. */
export function hoursProblem(hours: DeliveryHours): string | null {
  for (const windows of Object.values(hours)) {
    for (const [open, close] of windows ?? []) {
      if (!/^\d{2}:\d{2}$/.test(open) || !/^\d{2}:\d{2}$/.test(close))
        return "Opening times look like 09:00";
      if (close <= open) return "A window must close after it opens";
    }
  }
  return null;
}

// ---- Addresses and the drop-off pin ----

export interface AddressHit {
  latitude: number;
  longitude: number;
  displayName: string;
}

/** A client's saved address as a dispatcher finds it: only what is needed to fill in a delivery. */
export interface SavedAddressHit {
  id: string;
  clientName: string;
  clientPhone: string;
  label: string;
  address: string;
  latitude: number;
  longitude: number;
  notes: string;
}

/** The distance in plain words: 850 -> "850 m", 3400 -> "3.4 km". */
export function distanceText(metres: number): string {
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

/** The time in plain words: 1398 s -> "about 23 min". */
export function minutesText(seconds: number): string {
  return `about ${Math.max(1, Math.round(seconds / 60))} min`;
}

/** What to tell a dispatcher about where the pin is, or null when there is nothing to say yet. */
export function pinSummary(
  q: Pick<DeliveryQuote, "distanceM" | "seconds" | "outsideArea"> & { routeSource?: string | null } | null,
): string | null {
  if (!q || q.distanceM == null) return null;
  const how = `${distanceText(q.distanceM)} from the site, ${q.seconds != null ? minutesText(q.seconds) : "time unknown"}${q.routeSource === "estimate" ? " (estimated)" : ""}`;
  return q.outsideArea ? `Outside the delivery area. ${how}.` : `${how}.`;
}

/** A coordinate pair as short text, for showing where a pin is when there is no map. */
export const coordinatesText = (lat: number, lng: number): string =>
  `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

/** A link that opens the point in the phone's or computer's maps app. */
export const mapsUrl = (lat: number, lng: number): string =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** The tracking page's line about who is bringing it, or "" before anyone is. */
export function driverLine(driverIs: "rider" | "owner", firstName: string): string {
  if (!firstName) return "";
  return driverIs === "owner" ? `${firstName} is bringing your order.` : `Your rider is ${firstName}.`;
}

export type RiderMode = "team" | "self";

/** What the site's "who delivers" choices amount to, in a sentence, for the review step. */
export function whoDeliversText(mode: RiderMode, selfName: string, maxAtOnce: number): string {
  const who =
    mode === "self"
      ? selfName
        ? `${selfName} delivers every order`
        : "Whoever is delivering takes each order"
      : "A dispatcher gives each order to a rider";
  return `${who}; ${maxAtOnce === 1 ? "one delivery at a time" : `up to ${maxAtOnce} at a time`}`;
}

/** A rider in a picker: name, a note for a manager who also rides, and how busy they are. */
export function riderLabel(r: Pick<DeliveryRider, "name" | "openJobs" | "alsoRides">): string {
  const bits = [r.alsoRides ? "manager" : "", r.openJobs ? `${r.openJobs} open` : ""].filter(Boolean);
  return bits.length ? `${r.name} (${bits.join(", ")})` : r.name;
}

// ---- the delivery ordering page (slice 1e): the vendor's side ----

export type PaymentMode = "cash_on_delivery" | "card_at_door";
export const PAYMENT_LABEL: Record<PaymentMode, string> = {
  cash_on_delivery: "Cash on delivery",
  card_at_door: "Card machine at the door",
};

export type OrderStatus = "placed" | "accepted" | "on_the_way" | "delivered" | "declined" | "expired" | "cancelled" | "failed";

export interface StaffOrder {
  id: string;
  number: number;
  siteId: string;
  siteName: string;
  status: OrderStatus;
  contactName: string;
  contactPhone: string;
  address: string;
  addressNotes: string;
  note: string;
  paymentMode: PaymentMode;
  prepMinutes: number | null;
  answerBy: string | null;
  declinedReason: string;
  deliveryId: string | null;
  placedAt: string;
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  lines: { name: string; quantity: number; lineTotalCents: number }[];
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Waiting for the kitchen",
  accepted: "Accepted",
  on_the_way: "On the way",
  delivered: "Delivered",
  declined: "Declined",
  expired: "Not answered in time",
  cancelled: "Cancelled",
  failed: "Could not be delivered",
};

export const DECLINE_REASONS = ["Too busy right now", "Sold out", "Too far", "Closing soon", "Could not confirm the address"];

/** "Answer in 7 min" for the kitchen's countdown; "Overdue" once it has lapsed. */
export function answerCountdown(answerBy: string | null, now = Date.now()): string {
  if (!answerBy) return "";
  const left = new Date(answerBy).getTime() - now;
  if (left <= 0) return "Overdue";
  return `Answer in ${Math.ceil(left / 60000)} min`;
}

/** The preparation time typed in the accept sheet, or null when it is not 1 to 240 whole minutes. */
export function parsePrepMinutes(text: string): number | null {
  const n = Number(text.trim());
  return Number.isInteger(n) && n >= 1 && n <= 240 ? n : null;
}

// ---- out on a delivery (slice 1f) ----

/** The site is out because its owner-driver is on a delivery. `covered`: someone else is on hand. */
export interface SiteOut {
  backAt: string;
  minutes: number;
  behaviour: "pause" | "hold";
  covered: boolean;
}

/** "back in about 12 minutes" or "back in about a minute". */
export function backText(minutes: number): string {
  return minutes <= 1 ? "back in about a minute" : `back in about ${minutes} minutes`;
}

/** The banner: where the owner is and when they should be home. */
export function outBannerText(out: SiteOut, siteName = ""): string {
  const at = new Date(out.backAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const where = siteName ? `${siteName}: ` : "";
  return `${where}out on a delivery, ${backText(out.minutes)} (about ${at})${out.covered ? ". Someone else is here, so orders carry on" : ""}.`;
}

// ---- temporary riders, pay and settling up (slice 1d) ----

export type AccessState = "permanent" | "active" | "expiring" | "ended";

export interface TempRider {
  id: string;
  name: string;
  email: string;
  status: string;
  siteIds: string[];
  state: AccessState;
  accessUntil: string | null;
  payPerTrip: boolean;
  trips: number;
  payCents: number;
  tipsCents: number;
  owedCents: number;
}

export interface Earnings {
  trips: number;
  payCents: number;
  tipsCents: number;
  owedCents: number;
  today: { trips: number; payCents: number; tipsCents: number };
  payPerTrip: boolean;
  rating: RiderRating;
}

export interface RiderRating {
  /** Hidden (null) until the rider has the minimum number of ratings. */
  average: number | null;
  count: number;
  minimum: number;
  days: number;
}

export interface SettleRow {
  riderId: string;
  riderName: string;
  trips: number;
  payCents: number;
  tipsCents: number;
  cashExpectedCents: number;
  temporary: boolean;
}

export interface Settlement {
  id: string;
  riderId: string;
  riderName: string;
  trips: number;
  payCents: number;
  tipsCents: number;
  cashExpectedCents: number;
  cashHandedInCents: number;
  differenceCents: number;
  note: string;
  createdAt: string;
}

export type AccessDuration = "today" | "24h" | "7d" | "date";
export const DURATION_LABEL: Record<AccessDuration, string> = {
  today: "Until the end of today",
  "24h": "24 hours",
  "7d": "7 days",
  date: "Until a date I choose (up to 90 days)",
};
export const MAX_ACCESS_DAYS = 90;

/** "Ends Tue 14:00", "Ends in 30 min" or "Access ended" for a temporary rider. */
export function accessText(state: AccessState, until: string | null, now = Date.now()): string {
  if (state === "permanent") return "";
  if (state === "ended" || !until) return "Access ended";
  const ms = new Date(until).getTime() - now;
  if (state === "expiring") return `Ends in ${Math.max(1, Math.ceil(ms / 60000))} min`;
  return `Ends ${new Date(until).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}`;
}

/** The settle-up gap in words. */
export function differenceText(cents: number): string {
  if (cents === 0) return "Matches";
  return cents < 0 ? `Short by ${randsText(-cents)}` : `Over by ${randsText(cents)}`;
}

/** A pay rule from the fee draft: the same flat or banded shape, without a free-over total. */
export function payRuleFromDraft(draft: FeeDraft): Record<string, unknown> {
  const rule = { ...feeRuleFromDraft(draft) } as Record<string, unknown>;
  delete rule.freeOverCents;
  return rule;
}

/** Cents from what a person typed in a rands field ("R 150,50"): null when it is not an amount. */
export const handedInCents = (text: string): number | null => {
  const clean = text.replace(/[^0-9.,]/g, "").replace(",", ".");
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

// ---- the table service link (slice 1g) ----

/** What the kitchen says before "Picked up". Only ever a warning. */
export interface PickupCheck {
  linked: boolean;
  foodReady: boolean;
  openTickets: number;
}

/** The questions to ask before a pickup goes ahead, in plain words; empty when there is nothing to warn about. */
export function pickupWarnings(c: PickupCheck): string[] {
  if (!c.linked) return [];
  const out: string[] = [];
  if (!c.foodReady) out.push("The kitchen has not marked this order ready.");
  if (c.openTickets > 0)
    out.push(
      `You still have ${c.openTickets} ${c.openTickets === 1 ? "order" : "orders"} to make. Leaving now will leave ${c.openTickets === 1 ? "it" : "them"} waiting.`,
    );
  return out;
}

// ---- special trading days (slice 1h) ----

export interface DaySpot {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface SpecialDay {
  /** YYYY-MM-DD in site local time. */
  date: string;
  deliver: boolean;
  hours?: [string, string][];
  pickup?: DaySpot;
  note?: string;
}

export interface TodayView {
  delivering: boolean;
  reason: string;
  pickup: DaySpot | null;
  note: string;
  special: boolean;
  /** One sentence for people: "We are at the Saturday Market today, delivering 12:00 to 15:00." */
  line: string;
}

/** "Sat 27 Dec: delivering 12:00 to 15:00 at Saturday Market" or "Sat 27 Dec: not delivering". */
export function dayLabel(d: SpecialDay): string {
  const when = new Date(`${d.date}T12:00:00`).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
  if (!d.deliver) return `${when}: not delivering`;
  const hours = d.hours?.length ? ` ${d.hours.map(([a, b]) => `${a} to ${b}`).join(" and ")}` : "";
  const spot = d.pickup ? ` at ${d.pickup.name || d.pickup.address}` : "";
  return `${when}: delivering${hours}${spot}`;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** What is wrong with a day being edited, in plain words; null when it can be saved. */
export function dayProblem(
  d: { date: string; deliver: boolean; from: string; to: string; spot: DaySpot | null; wantSpot: boolean },
  taken: string[],
  today: string,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return "Choose the date";
  if (d.date < today) return "Choose today or a day ahead";
  if (taken.includes(d.date)) return "That date is already in the list";
  if (d.deliver && (d.from || d.to)) {
    if (!TIME.test(d.from) || !TIME.test(d.to)) return "Times look like 12:00";
    if (d.to <= d.from) return "The day must close after it opens";
  }
  if (d.deliver && d.wantSpot && (!d.spot || d.spot.address.trim().length < 3)) return "Choose where you will be on the map";
  return null;
}

/** Days from the editor's fields into the shape the server stores. */
export function dayFromDraft(d: {
  date: string;
  deliver: boolean;
  from: string;
  to: string;
  spot: DaySpot | null;
  wantSpot: boolean;
  note: string;
}): SpecialDay {
  const out: SpecialDay = { date: d.date, deliver: d.deliver };
  if (d.deliver && d.from && d.to) out.hours = [[d.from, d.to]];
  if (d.deliver && d.wantSpot && d.spot) out.pickup = d.spot;
  if (d.note.trim()) out.note = d.note.trim();
  return out;
}

// ---- road distances (slice 2a) ----

export interface RoutingStatus {
  source: "road" | "estimate";
  configured: boolean;
  lastFailureAt: string | null;
}

/** The one-line status on the delivery settings: road distances, estimates, or estimates because the server failed. */
export function routingLine(r: RoutingStatus, now = Date.now()): string {
  if (r.source === "road") return "Using road distances";
  if (!r.configured) return "Distances are estimates (no routing server is set up)";
  const at = r.lastFailureAt ? new Date(r.lastFailureAt) : null;
  const recent = at && now - at.getTime() < 3_600_000;
  return recent
    ? `Distances are estimates for now: the routing server did not answer at ${at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : "Distances are estimates";
}

// ---- ratings and issues (slice 2b) ----

export type IssueKind =
  | "missing_item"
  | "wrong_order"
  | "food_quality"
  | "late"
  | "damaged"
  | "rider_conduct"
  | "never_arrived"
  | "other";
export type Responsible = "kitchen" | "rider" | "customer" | "nobody";

export const RESPONSIBLE_LABEL: Record<Responsible, string> = {
  kitchen: "The kitchen",
  rider: "The rider",
  customer: "The customer",
  nobody: "Nobody",
};

export interface FeedbackIssue {
  id: string;
  kind: IssueKind;
  label: string;
  note: string;
  status: "open" | "resolved";
  resolution: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface FeedbackView {
  canRate: boolean;
  hasOrder: boolean;
  rating: {
    deliveryStars: number | null;
    orderStars: number | null;
    comment: string;
    canEdit: boolean;
  } | null;
  canReport: boolean;
  issues: FeedbackIssue[];
  kinds: { key: IssueKind; label: string }[];
}

export interface StaffIssue extends FeedbackIssue {
  deliveryId: string;
  reference: string;
  orderNumber: number | null;
  riderName: string;
  siteId: string | null;
  responsible: Responsible | null;
  defaultOwner: "kitchen" | "rider" | "either";
}

export interface Mean {
  average: number | null;
  count: number;
}

export interface FeedbackSummary {
  days: number;
  delivery: Mean;
  order: Mean;
  openIssues: number;
  needsALook: { riderId: string; riderName: string; average: number; count: number }[];
  minimum: number;
  below: number;
}

export interface StaffRating {
  id: string;
  deliveryId: string;
  reference: string;
  orderNumber: number | null;
  riderName: string;
  deliveryStars: number | null;
  orderStars: number | null;
  comment: string;
  createdAt: string;
  siteId: string | null;
}

/** "4.6 from 23 ratings": the count is always shown so a small sample is never hidden. */
export function averageText(average: number | null, count: number): string {
  if (!count || average === null) return "No ratings yet";
  return `${average.toFixed(1)} from ${count} rating${count === 1 ? "" : "s"}`;
}

/** What a rider sees of themselves: nothing but the count until there are enough ratings. */
export function riderRatingText(r: RiderRating): string {
  if (r.average === null)
    return r.count === 0
      ? "No ratings yet"
      : `${r.count} of ${r.minimum} ratings so far. Your average shows once you have ${r.minimum}.`;
  return `Your rating ${averageText(r.average, r.count)}`;
}

export const STAR_WORD = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function starsLabel(n: number | null): string {
  return n ? `${n} of 5, ${STAR_WORD[n]}` : "Not rated";
}

// ---- offers, expiry and auto-assign (slice 2c) ----

export type DispatchMode = "manual" | "offer" | "assign";

export const DISPATCH_CHOICES: { value: DispatchMode; label: string }[] = [
  { value: "manual", label: "A dispatcher gives each job to a rider" },
  { value: "offer", label: "Offer each job to one rider at a time" },
  { value: "assign", label: "Give each job to the best rider straight away" },
];

export const DISPATCH_HELP: Record<DispatchMode, string> = {
  manual: "Jobs wait on the board until someone chooses a rider.",
  offer:
    "The rider with the fewest jobs is offered it first. If they say no or do not answer it goes to the next. Nobody is offered the same job twice.",
  assign:
    "The rider with the fewest jobs gets it at once. If they hand it back it goes to the next, up to three times.",
};

export interface RiderOffer {
  id: string;
  deliveryId: string;
  pickupName: string;
  /** Street and suburb only; the full address comes with accepting. */
  place: string;
  distanceM: number | null;
  feeCents: number;
  expiresAt: string;
  secondsLeft: number;
}

export interface JobOffer {
  id: string;
  riderName: string;
  outcome: "open" | "accepted" | "declined" | "expired" | "withdrawn";
  reason: string;
  sentAt: string;
  secondsLeft: number;
  attempt: number;
}

export const OFFER_OUTCOME_LABEL: Record<JobOffer["outcome"], string> = {
  open: "Waiting for an answer",
  accepted: "Accepted",
  declined: "Said no",
  expired: "Did not answer",
  withdrawn: "Taken back",
};

/** Whole seconds left on an offer from the time it was fetched, never below zero. */
export function offerSecondsLeft(
  secondsLeftAtFetch: number,
  fetchedAt: number,
  now: number,
): number {
  return Math.max(0, secondsLeftAtFetch - Math.floor((now - fetchedAt) / 1000));
}

export function offerCountdownText(seconds: number): string {
  if (seconds <= 0) return "This offer has ended";
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s left` : `${seconds}s left`;
}

export function dispatchSettingsProblem(
  mode: DispatchMode,
  offerSeconds: number,
  stuckNew: number,
  stuckAssigned: number,
): string | null {
  if (mode === "manual") return null;
  if (
    mode === "offer" &&
    (!Number.isInteger(offerSeconds) || offerSeconds < 30 || offerSeconds > 300)
  )
    return "An offer lasts 30 to 300 seconds";
  if (!Number.isInteger(stuckNew) || stuckNew < 1 || stuckNew > 120)
    return "The no-rider warning is 1 to 120 minutes";
  if (!Number.isInteger(stuckAssigned) || stuckAssigned < 1 || stuckAssigned > 240)
    return "The not-picked-up warning is 1 to 240 minutes";
  return null;
}

// ---- runs: a few nearby jobs on one trip (slice 2d) ----

export interface RunSuggestion {
  siteId: string;
  savingM: number;
  savingText: string;
  longestWait: number;
  riderId: string | null;
  riderName: string;
  jobs: { id: string; reference: string; address: string; waited: number; status: string }[];
}

export interface Trip {
  id: string;
  siteId: string | null;
  riderId: string;
  riderName: string;
  state: "planned" | "out" | "done";
  pickedUpAt: string | null;
  closedAt: string | null;
  stops: {
    deliveryId: string;
    position: number;
    status: string;
    reference: string;
    name: string;
    address: string;
    dropoffPoint: { lat: number; lng: number } | null;
    cashDueCents: number;
  }[];
}

export function stopText(position: number, of: number): string {
  return `Stop ${position} of ${of}`;
}

export function runSettingsProblem(
  on: boolean,
  size: number,
  gap: number,
  window: number,
  wait: number,
): string | null {
  if (!on) return null;
  if (!Number.isInteger(size) || size < 2 || size > 4) return "A trip has 2 to 4 jobs";
  if (!Number.isInteger(gap) || gap < 300 || gap > 5000)
    return "The gap between drop-offs is 300 to 5000 metres";
  if (!Number.isInteger(window) || window < 5 || window > 60)
    return "Orders made within 5 to 60 minutes of each other";
  if (!Number.isInteger(wait) || wait < 10 || wait > 90)
    return "The waiting limit is 10 to 90 minutes";
  return null;
}

/** A trip can be picked up while at least one stop is still waiting for the rider to collect it. */
export function canPickUpTrip(trip: Pick<Trip, "stops">): boolean {
  return trip.stops.some((s) => s.status === "assigned");
}

// ---- live location, consent and the map (slice 2e) ----

export interface MapConfig {
  tileUrl: string;
  attribution: string;
}

export interface LivePosition {
  live: boolean;
  lat?: number;
  lng?: number;
  at?: string;
  state?: "live" | "stale";
  seen?: string;
  eta?: string;
  dropoff?: { lat: number; lng: number };
  map: MapConfig;
}

export interface RiderOnMap {
  riderId: string;
  riderName: string;
  mode: "job" | "available";
  lat: number;
  lng: number;
  at: string;
  state: "live" | "stale" | "hidden";
  seen: string;
  jobs: {
    id: string;
    reference: string;
    address: string;
    point: { lat: number; lng: number } | null;
  }[];
}

export interface Trail {
  points: { lat: number; lng: number; at: string }[];
  dropoff: { lat: number; lng: number } | null;
  keptDays: number;
  map: MapConfig;
}

/** What a rider is told before they first share. The version in the server must change with this wording. */
export const LOCATION_CONSENT_LINES = [
  "Your position is shared while you carry a delivery, from pick-up until it is delivered.",
  "The customer you are bringing it to sees where you are on a map. They never see your name or phone number.",
  "Dispatchers and managers at your site see it too. A manager can look at the route of a delivery if there is a dispute.",
  "The route is deleted after a few days. Nothing is collected before pick-up or after the delivery.",
  "You can stop sharing at any time. Nobody is penalised for it.",
];

export const SHARE_EVERY_MS = 10_000;
export const SHARE_AVAILABLE_EVERY_MS = 60_000;

export function sharingBanner(mode: "job" | "available"): string {
  return mode === "job"
    ? "Sharing your location for this delivery"
    : "Sharing your location while you are available";
}

/** The line under the customer's map: how fresh the point is and about how far. */
export function liveLine(p: Pick<LivePosition, "seen" | "eta" | "state">): string {
  const parts = [p.eta, p.state === "stale" ? p.seen : ""].filter(Boolean);
  return parts.join(", ") || "On the way";
}

/** Whether a rider screen should be sending a position now. */
export function shouldShare(opts: {
  consented: boolean;
  onTheRoad: boolean;
  available: boolean;
  shareWhileAvailable: boolean;
  paused: boolean;
}): "job" | "available" | null {
  if (!opts.consented || opts.paused) return null;
  if (opts.onTheRoad) return "job";
  return opts.available && opts.shareWhileAvailable ? "available" : null;
}

export function retentionProblem(days: number): string | null {
  return Number.isInteger(days) && days >= 1 && days <= 90 ? null : "Routes are kept 1 to 90 days";
}
