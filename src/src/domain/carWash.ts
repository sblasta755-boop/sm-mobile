/** Car wash module types and small helpers. The web app has the same shapes in
 * smart-property-operations/src/src/lib/smartclean/carWash.ts. Nothing here is shared with table service. */

export type CarWashStatus = "queued" | "washing" | "done" | "collected" | "cancelled";
export type PayMethod = "cash" | "card" | "eft";

export interface CarWashConfig {
  requirePlate: boolean;
  askDamageNote: boolean;
  driveOffMinutes: number;
  payMethods: PayMethod[];
  askRating: boolean;
  ratingPrompt: string;
  marketingConsentText: string;
}

export interface CarWashMe {
  canOperate: boolean;
  canManage: boolean;
  canChooseRoles: boolean;
  config: CarWashConfig;
}

export interface CarWashRoles {
  configured: boolean;
  roles: { key: string; label: string; on: boolean }[];
}

/** A stall where the car stands, or a drive-through run. */
export type WashKind = "wash_bay" | "wash_lane";
export const WASH_KIND_LABEL: Record<WashKind, string> = { wash_bay: "Wash bay", wash_lane: "Wash lane" };

export interface CarWashBay {
  id: string;
  siteId: string;
  name: string;
  code: string;
  active: boolean;
  /** The space in the site layout: its type, floor and id. */
  kind: WashKind;
  floor: string | null;
  locationId: string;
  /** What the bay poster's QR code opens. */
  url: string;
}
export interface CarWashBayInput {
  siteId: string;
  name: string;
  active: boolean;
  kind: WashKind;
}

export interface CarWashPackage {
  id: string;
  siteId: string | null;
  kind: "package" | "addon";
  name: string;
  description: string;
  priceCents: number;
  durationMinutes: number;
  checklistTemplateId: string | null;
  active: boolean;
}
export type CarWashPackageInput = Omit<CarWashPackage, "id">;

export interface CarWashJob {
  id: string;
  siteId: string;
  bayId: string | null;
  bayName: string;
  plate: string;
  vehicleNote: string;
  damageNote: string;
  status: CarWashStatus;
  packageName: string;
  addons: { id: string; name: string; priceCents: number }[];
  totalCents: number;
  taskId: string | null;
  assigneeId: string | null;
  paid: boolean;
  paidMethod: PayMethod | null;
  paidAt: string | null;
  collectedAt: string | null;
  ratingComment: string;
  doneAt: string | null;
  rating: number | null;
  driveOffRisk: boolean;
  /** Extras the customer asked for, waiting for an attendant. */
  extraRequests: { id: string; name: string; priceCents: number; status: string }[];
  customerLinked: boolean;
  publicToken: string | null;
  createdAt: string;
}

export interface CarWashJobInput {
  siteId: string;
  bayId: string | null;
  plate: string;
  vehicleNote: string;
  damageNote: string;
  packageId: string;
  addonIds: string[];
  assigneeId: string | null;
  requestId: string;
}

export interface CarWashTemplate {
  key: string;
  kind: "package" | "addon";
  name: string;
  description: string;
  priceCents: number;
  durationMinutes: number;
  steps: string[];
}

export const STATUS_LABEL: Record<CarWashStatus, string> = {
  queued: "Waiting",
  washing: "Washing",
  done: "Done",
  collected: "Collected",
  cancelled: "Cancelled",
};

/** The next step a job can take, or null when there is none. */
export function nextStatus(job: CarWashJob): { status: CarWashStatus; label: string } | null {
  if (job.status === "queued") return { status: "washing", label: "Start wash" };
  if (job.status === "washing") return { status: "done", label: "Mark done" };
  if (job.status === "done" && job.paid) return { status: "collected", label: "Handed over" };
  return null;
}

/** Whole rand typed in a box ("85", "85.50") to cents; null when it is not an amount. */
export function randsToCents(text: string): number | null {
  const n = Number(text.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n * 100) : null;
}

export function newRequestId(): string {
  return `cw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** One job with its story, for the history pop-up. */
export interface CarWashJobDetail extends CarWashJob {
  siteName: string;
  washerName: string | null;
  timeline: { action: string; at: string; by: string | null; detail: string | null }[];
  checklist: { id: string; label: string; done: boolean }[];
  photos: { id: string; kind: string; filePath: string }[];
}

export const EVENT_LABEL: Record<string, string> = {
  car_wash_job_created: "Car booked in",
  car_wash_job_washing: "Wash started",
  car_wash_job_done: "Wash finished",
  car_wash_job_paid: "Payment taken",
  car_wash_job_collected: "Handed over",
  car_wash_job_cancelled: "Cancelled",
  car_wash_extra_approved: "Extra added",
  car_wash_extra_declined: "Extra declined",
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Today", "Yesterday" or "Mon 7 Dec": the heading a visit sits under in the history. */
export function dayLabel(iso: string, now = new Date()): string {
  const day = new Date(iso);
  const daysAgo = Math.round((new Date(now.toDateString()).getTime() - new Date(day.toDateString()).getTime()) / 86_400_000);
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${WEEKDAYS[day.getDay()]} ${day.getDate()} ${MONTHS[day.getMonth()]}`;
}

/** How long ago, in the largest unit that reads naturally: "12 min", "3 h", "2 days". */
export function since(iso: string, now = new Date()): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / (60 * 24));
  return days === 1 ? "1 day" : `${days} days`;
}
