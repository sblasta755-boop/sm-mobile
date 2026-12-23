// The Soma rider pool and the vendor directory (Phase 4). SCREENS ONLY for now: every screen talks to the
// `PoolService` below, which is a stub. No backend route exists, nothing is matched, nobody is paid and nothing is
// saved. The real service replaces `pool` and the screens stay as they are.
//
// Wording: riders are "independent riders". Rider status, insurance, liability and tax are unresolved and need a
// lawyer's review (see docs/plans/own-delivery-plan.md, Risks). Every piece of terms text here is a placeholder.

export const NOT_AVAILABLE = "The rider pool is not available yet. Nothing was sent.";

// ---- pricing (sample numbers: the real bands come from the pool's rules) ----

export const POOL_BANDS: { upToM: number; cents: number }[] = [
  { upToM: 2000, cents: 3500 },
  { upToM: 5000, cents: 5500 },
  { upToM: 10000, cents: 8500 },
];

/** What a trip of this length costs the vendor from the sample bands, or null beyond the last band. */
export function poolTripPrice(distanceM: number | null | undefined): number | null {
  if (distanceM == null || distanceM < 0) return null;
  return POOL_BANDS.find((b) => distanceM <= b.upToM)?.cents ?? null;
}

export function priceText(cents: number | null): string {
  return cents === null ? "Too far for the pool" : `R${(cents / 100).toFixed(2)}`;
}

export function withinBudget(priceCents: number | null, maxCents: number): boolean {
  return priceCents !== null && priceCents <= maxCents;
}

// ---- a vendor asking the pool for a rider ----

export type PoolRequestState = "searching" | "found" | "nobody" | "cancelled";

export const POOL_REQUEST_LABEL: Record<PoolRequestState, string> = {
  searching: "Looking for a rider",
  found: "A rider is on the way to you",
  nobody: "Nobody is available right now",
  cancelled: "Cancelled",
};

export interface PoolSettings {
  useWhenNoneFree: boolean;
  maxPerTripCents: number;
  autoAskAfterMinutes: number;
  listInDirectory: boolean;
}

export const DEFAULT_POOL_SETTINGS: PoolSettings = {
  useWhenNoneFree: false,
  maxPerTripCents: 8500,
  autoAskAfterMinutes: 10,
  listInDirectory: false,
};

export function poolSettingsProblem(s: PoolSettings): string | null {
  if (!Number.isInteger(s.maxPerTripCents) || s.maxPerTripCents < 1000 || s.maxPerTripCents > 50000)
    return "The most you pay per trip is R10 to R500";
  if (
    !Number.isInteger(s.autoAskAfterMinutes) ||
    s.autoAskAfterMinutes < 1 ||
    s.autoAskAfterMinutes > 60
  )
    return "Ask the pool after 1 to 60 minutes";
  return null;
}

// ---- a rider joining the pool ----

export type VehicleKind = "bicycle" | "motorbike" | "car";
export const VEHICLE_LABEL: Record<VehicleKind, string> = {
  bicycle: "Bicycle",
  motorbike: "Motorbike",
  car: "Car",
};

export interface PoolApplicationDraft {
  displayName: string;
  phone: string;
  vehicle: VehicleKind | "";
  plate: string;
  areas: string[];
  hours: string;
  agreed: boolean;
}

export const EMPTY_APPLICATION: PoolApplicationDraft = {
  displayName: "",
  phone: "",
  vehicle: "",
  plate: "",
  areas: [],
  hours: "",
  agreed: false,
};

export const POOL_AREAS = [
  "Sandton",
  "Rosebank",
  "Randburg",
  "Midrand",
  "Centurion",
  "Pretoria East",
  "Soweto",
  "Johannesburg CBD",
];

export const APPLICATION_STEPS = [
  "about",
  "vehicle",
  "areas",
  "documents",
  "payouts",
  "terms",
  "review",
] as const;

/** What stops a rider moving on from a step. The documents and payouts steps explain; they collect nothing. */
export function applicationProblem(
  step: (typeof APPLICATION_STEPS)[number],
  d: PoolApplicationDraft,
): string | null {
  switch (step) {
    case "about":
      if (d.displayName.trim().length < 2) return "Enter your name";
      if (d.phone.replace(/[^\d]/g, "").length < 9)
        return "Enter a phone number we can reach you on";
      return null;
    case "vehicle":
      if (!d.vehicle) return "Choose how you ride";
      if (d.vehicle !== "bicycle" && d.plate.trim().length < 3) return "Enter the number plate";
      return null;
    case "areas":
      return d.areas.length === 0 ? "Choose at least one area" : null;
    case "terms":
      return d.agreed ? null : "Read the terms and tick to agree";
    default:
      return null;
  }
}

export const DOCUMENT_LIST = [
  "Your identity document (checked by a verification partner, not by us)",
  "A clear photo of yourself",
  "Your driver's licence, if you ride a motorbike or drive a car",
  "Proof that your vehicle is insured, where it applies",
];

export const PAYOUT_TEXT =
  "Payouts are set up on our payment partner's own secure page after you are approved. We never ask for, see or keep your bank details here.";

export const TERMS_PLACEHOLDER =
  "Placeholder terms. These will be replaced with terms reviewed by a lawyer before the pool opens. Nothing here is a contract.";

// ---- what a pool rider sees ----

export interface PoolOffer {
  id: string;
  vendor: string;
  /** Street and suburb only until the offer is accepted. */
  place: string;
  distanceM: number;
  payCents: number;
  secondsLeft: number;
}

export interface PoolPayout {
  id: string;
  label: string;
  tripsCount: number;
  payCents: number;
  tipsCents: number;
  state: "paid" | "waiting";
  at: string;
}

export function payoutTotals(rows: PoolPayout[]): {
  paidCents: number;
  waitingCents: number;
  trips: number;
} {
  let paid = 0;
  let waiting = 0;
  let trips = 0;
  for (const r of rows) {
    trips += r.tripsCount;
    if (r.state === "paid") paid += r.payCents + r.tipsCents;
    else waiting += r.payCents + r.tipsCents;
  }
  return { paidCents: paid, waitingCents: waiting, trips };
}

export function previewOffers(): PoolOffer[] {
  return [
    {
      id: "o1",
      vendor: "Corner Kitchen",
      place: "Oak Avenue, Rosebank",
      distanceM: 1800,
      payCents: 3500,
      secondsLeft: 75,
    },
    {
      id: "o2",
      vendor: "Mama's Grill",
      place: "Main Road, Randburg",
      distanceM: 4200,
      payCents: 5500,
      secondsLeft: 40,
    },
  ];
}

export function previewPayouts(now = Date.now()): PoolPayout[] {
  const at = (days: number) => new Date(now - days * 86_400_000).toISOString();
  return [
    {
      id: "y1",
      label: "This week so far",
      tripsCount: 9,
      payCents: 41500,
      tipsCents: 3200,
      state: "waiting",
      at: at(0),
    },
    {
      id: "y2",
      label: "Last week",
      tripsCount: 22,
      payCents: 103000,
      tipsCents: 9100,
      state: "paid",
      at: at(7),
    },
  ];
}

// ---- the platform operator's list ----

export type ApplicationState = "new" | "documents" | "approved" | "declined";
export const APPLICATION_STATE_LABEL: Record<ApplicationState, string> = {
  new: "New",
  documents: "Documents needed",
  approved: "Approved",
  declined: "Declined",
};

export interface PoolApplicant {
  id: string;
  name: string;
  vehicle: VehicleKind;
  areas: string[];
  state: ApplicationState;
  at: string;
}

export function previewApplicants(now = Date.now()): PoolApplicant[] {
  const at = (days: number) => new Date(now - days * 86_400_000).toISOString();
  return [
    {
      id: "a1",
      name: "Sipho M.",
      vehicle: "motorbike",
      areas: ["Rosebank", "Sandton"],
      state: "new",
      at: at(0),
    },
    {
      id: "a2",
      name: "Thandi K.",
      vehicle: "bicycle",
      areas: ["Johannesburg CBD"],
      state: "documents",
      at: at(2),
    },
    {
      id: "a3",
      name: "Pieter V.",
      vehicle: "car",
      areas: ["Centurion", "Midrand"],
      state: "approved",
      at: at(5),
    },
  ];
}

export function declineProblem(reason: string): string | null {
  return reason.trim().length < 3 ? "Say why you are declining this application" : null;
}

// ---- the customer's directory ----

export interface DirectoryVendor {
  id: string;
  name: string;
  cuisine: string[];
  area: string;
  openNow: boolean;
  deliversToYou: boolean;
  minOrderCents: number;
  feeFromCents: number;
  /** The vendor's own ordering page. */
  slug: string;
}

export function previewVendors(): DirectoryVendor[] {
  return [
    {
      id: "v1",
      name: "Corner Kitchen",
      cuisine: ["Burgers", "Chips"],
      area: "Rosebank",
      openNow: true,
      deliversToYou: true,
      minOrderCents: 8000,
      feeFromCents: 3000,
      slug: "sample-corner-kitchen",
    },
    {
      id: "v2",
      name: "Mama's Grill",
      cuisine: ["Braai", "Pap"],
      area: "Randburg",
      openNow: true,
      deliversToYou: false,
      minOrderCents: 10000,
      feeFromCents: 3500,
      slug: "sample-mamas-grill",
    },
    {
      id: "v3",
      name: "Green Bowl",
      cuisine: ["Salads", "Healthy"],
      area: "Sandton",
      openNow: false,
      deliversToYou: true,
      minOrderCents: 6000,
      feeFromCents: 2500,
      slug: "sample-green-bowl",
    },
  ];
}

export function directoryFilter(
  vendors: DirectoryVendor[],
  f: { q: string; openNow: boolean; deliversToMe: boolean; cuisine: string },
): DirectoryVendor[] {
  const q = f.q.trim().toLowerCase();
  return vendors.filter(
    (v) =>
      (!q || `${v.name} ${v.area} ${v.cuisine.join(" ")}`.toLowerCase().includes(q)) &&
      (!f.openNow || v.openNow) &&
      (!f.deliversToMe || v.deliversToYou) &&
      (!f.cuisine || v.cuisine.includes(f.cuisine)),
  );
}

export function cuisines(vendors: DirectoryVendor[]): string[] {
  return Array.from(new Set(vendors.flatMap((v) => v.cuisine))).sort();
}

// ---- the one seam for the real logic ----

export interface PoolResult {
  status: "unavailable";
  message: string;
}

export interface PoolService {
  requestRider(input: { deliveryId: string }): Promise<PoolResult>;
  apply(input: PoolApplicationDraft): Promise<PoolResult>;
  answerOffer(input: { offerId: string; accept: boolean }): Promise<PoolResult>;
  decideApplication(input: { id: string; approve: boolean; reason?: string }): Promise<PoolResult>;
}

const refuse = async (): Promise<PoolResult> => ({ status: "unavailable", message: NOT_AVAILABLE });

/** Today every call says the pool is not available. The real service plugs in here. */
export const pool: PoolService = {
  requestRider: refuse,
  apply: refuse,
  answerOffer: refuse,
  decideApplication: refuse,
};

// ---- the preview switch (this session only; a phone has no address bar to switch it from) ----

let previewOn = false;
export const poolPreviewOn = (): boolean => previewOn;
export const setPoolPreviewOn = (on: boolean): void => {
  previewOn = on;
};
