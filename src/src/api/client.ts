import type { StaffGroup } from "@/domain/staffGroups";
import type {
  MyBookingLinks,
  NewStaffReservation,
  PreorderAction,
  VenueFields,
  VenueQuote,
  VenueSpace,
  ReferralReport,
  Reservation,
  ReservationAction,
  ReservationConfig,
  ReservationDay,
  ReservationFloor,
  GuestHistory,
  ReservationAnalytics,
  ReservationCalendar,
  WaitlistEntry,
  ReservationFreeTable,
  ReservationSettings,
} from "@/domain/reservations";
import Constants from "expo-constants";
import type { CashState } from "@/features/cash";
import { isDefinitiveRefreshRejection } from "@/domain/refreshRejection";
import type { TableHistory } from "@/features/tableHistory";
import type { TableAnalytics } from "@/features/tableAnalytics";
import type { TableOverview } from "@/features/tableFloor";
import type { TableSplitRequestRecord ,
  AirbnbTurnover,
  Asset,
  CorrectiveAction,
  DemoUser,
  Incident,
  Inspection,
  Location,
  LocationLayoutPoint,
  Notification,
  QrCode,
  Site,
  SiteFloorPlanImage,
  StaffRole,
  StockAccess,
  MenuAccess,
  StockConversion,
  StockCountHelper,
  StockCountSession,
  StockHandoverReport,
  StockShift,
  StockItem,
  StockLevel,
  StockLocation,
  StockMovement,
  StockRestockTask,
  StockTransfer,
  InvoiceDraft,
  StockLoan,
  StockQualityIssue,
  StockSupplier,
  StockOverview,
  SubscriptionState,
  Task,
  TableRatingSummary,
  TableSession,
  TableResolve,
  PendingTableOrder,
  AddItemsMenu, PrepState, PrepTicket,
  BillRecord,
  BillSummary,
  CheckoutView,
  TakeawayOrder,
  TableOrder,
  TableOrderLineDecision,
  TableSessionOrders,
  TableSessionClaimResult,
  Tenant,
  WaiterSessionEndReason,
  WorkflowCandidates,
  WorkflowSignPayload,
  SiteClosure,
  RecipeLine,
  RecipeSetup,
  WasteEntry,
  WasteOptions,
} from "@/types/smartclean";
import type { VerificationStep, buildAnswers as buildVerificationAnswers } from "@/domain/verification";
import type {
  LabelDraft,
  LabelPreview,
  LabelPrintRecord,
  LabelPrintResult,
  LabelProduct,
  LabelProductInput,
  LabelTemplate,
  LabelTemplateInput,
} from "@/domain/labels";
import type {
  CarWashBay,
  CarWashBayInput,
  CarWashConfig,
  CarWashJob,
  CarWashJobDetail,
  CarWashJobInput,
  CarWashMe,
  CarWashPackage,
  CarWashPackageInput,
  CarWashRoles,
  CarWashTemplate,
  PayMethod,
} from "@/domain/carWash";
import type {
  Delivery,
  DeliveryConfig,
  DeliveryInput,
  DeliveryList,
  DeliveryMe,
  AddressHit,
  DeliveryQuote,
  SavedAddressHit,
  DeliveryManager,
  Earnings,
  RiderOnMap,
  Trail,
  MapConfig,
  RunSuggestion,
  Trip,
  JobOffer,
  RiderOffer,
  FeedbackIssue,
  FeedbackSummary,
  StaffIssue,
  StaffRating,
  PickupCheck,
  SettleRow,
  Settlement,
  TempRider,
  DeliveryRider,
  SiteOut,
  StaffOrder,
  DeliveryRoles,
  DeliveryStatusInput,
  SiteDeliverySettings,
} from "@/domain/delivery";
import { formatTime } from "@/services/formatDateTime";

const extraUrl =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ?? "";
export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  extraUrl ||
  "http://10.0.2.2:8000/api/v1"
).replace(/\/$/, "");

// No CUSTOMER_APP_BASE_URL here (removed - was briefly needed while the
// customer QR was session-scoped). The customer QR is now the table's
// own PERMANENT Location.qr - the same physical code the waiter scans to
// claim the table (see tables/index.tsx and scan.tsx's table-claim
// branch) - so the mobile app never needs to know where the customer
// web page is hosted; that's baked into the QR itself once whoever
// prints/sets it up points it at the right host. See
// TableSessionController's "Customer-facing" section docstring on the
// backend for the full reasoning behind this change.

export function fileUrl(filePath: string | undefined): string | undefined {
  if (!filePath) return undefined;
  // Files in object storage (R2) are saved as their full public address; files on
  // the server's own disk as "images/<name>". Both have to work, at any time.
  if (/^https?:\/\//i.test(filePath) || filePath.startsWith("data:"))
    return filePath;
  return `${API_BASE_URL}/${filePath.replace(/^\/+/, "")}`;
}

/** A resized copy of an uploaded photo, for places that show it small (see the
 * backend's /thumbs). Anything that is not an upload falls back to the original. */
export function thumbUrl(
  filePath: string | undefined,
  width = 640,
): string | undefined {
  if (!filePath) return undefined;
  // Either the server-disk form ("images/<name>") or the bucket's full address;
  // the backend's /thumbs finds the file wherever it is stored.
  const match = /^(?:https?:\/\/[^?#]+)?\/?images\/([^/?#]+)$/.exec(filePath);
  return match
    ? `${API_BASE_URL}/thumbs/${match[1]}?w=${width}`
    : fileUrl(filePath);
}

export interface BackendSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export interface BackendBootstrap {
  user: DemoUser;
  tenants: Tenant[];
  /** The organisation's plan and unlocked modules. Optional so a build
   * running against an older backend still type-checks. */
  subscription?: SubscriptionState;
  /** Organisation-chosen tag colours (lower-cased tag to colour name). */
  tagColors?: Record<string, string>;
  /** Field-staff role definitions. Optional so a build running against an older backend still type-checks. */
  staffRoles?: StaffRole[];
  /** This person's saved home-screen layouts. Absent from an older backend; null when their role has no
   * customisable home. The phone keeps its own copy and only replaces it when a rev is newer. */
  homeLayout?: ServerHomeLayouts | null;
  users: DemoUser[];
  sites: Site[];
  locations: Location[];
  qrCodes: QrCode[];
  tasks: Task[];
  // Module-gated server-side. The backend sends [] for a tier that does
  // not include one of these today and will omit the key entirely once
  // every client handles it - hence optional here, and ?? [] in
  // bootstrapState().
  inspections?: Inspection[];
  correctiveActions?: CorrectiveAction[];
  incidents?: Incident[];
  notifications: Notification[];
  attendance: Record<string, { clockedInAt?: string; siteId?: string }>;
  turnovers?: AirbnbTurnover[];
  stock?: StockItem[];
  assets?: Asset[];
}

/** One saved home layout as the server holds it. `rev` rises on every write; `locked` means an administrator set it. */
export interface ServerHomeLayout {
  layout: unknown;
  rev: number;
  locked: boolean;
  setBy?: string | null;
  updatedAt?: string;
}
export type ServerHomeLayouts = { phone?: ServerHomeLayout | null; desktop?: ServerHomeLayout | null };

/** The counts behind the operations cards. A block the person cannot see is absent from the answer. */
export const getHomeSummary = (token: string, blocks: string[]) =>
  request<import("@/domain/homeSummary").HomeSummaryData & { generatedAt?: string }>(
    `/home/summary?blocks=${encodeURIComponent(blocks.join(","))}`,
    {},
    token,
  );

export const putMyHomeLayout = (token: string, layout: unknown) =>
  request<{ homeLayout: ServerHomeLayout }>(
    "/me/home-layout",
    { method: "PUT", body: JSON.stringify({ surface: "phone", layout }) },
    token,
  );
export const resetMyHomeLayout = (token: string) =>
  request<void>("/me/home-layout?surface=phone", { method: "DELETE" }, token);

/** Someone else's home layout (the phone one): an organisation admin arranging an operations or site manager's... */
export const getUserHomeLayout = (token: string, userId: string) =>
  request<{ homeLayout: ServerHomeLayout | null }>(`/users/${userId}/home-layout?surface=phone`, {}, token);
export const putUserHomeLayout = (token: string, userId: string, layout: unknown, locked: boolean) =>
  request<{ homeLayout: ServerHomeLayout }>(
    `/users/${userId}/home-layout`,
    { method: "PUT", body: JSON.stringify({ surface: "phone", layout, locked }) },
    token,
  );
export const resetUserHomeLayout = (token: string, userId: string) =>
  request<void>(`/users/${userId}/home-layout?surface=phone`, { method: "DELETE" }, token);

/** ...and the platform operator doing the same for any person in any customer organisation. */
export const getPlatformHomeLayout = (token: string, tenantId: string, userId: string) =>
  request<{ homeLayout: ServerHomeLayout | null }>(
    `/platform/organisations/${tenantId}/users/${userId}/home-layout?surface=phone`,
    {},
    token,
  );
export const putPlatformHomeLayout = (token: string, tenantId: string, userId: string, layout: unknown, locked: boolean) =>
  request<{ homeLayout: ServerHomeLayout }>(
    `/platform/organisations/${tenantId}/users/${userId}/home-layout`,
    { method: "PUT", body: JSON.stringify({ surface: "phone", layout, locked }) },
    token,
  );
export const resetPlatformHomeLayout = (token: string, tenantId: string, userId: string) =>
  request<void>(`/platform/organisations/${tenantId}/users/${userId}/home-layout?surface=phone`, { method: "DELETE" }, token);

export async function loginToBackend(username: string, password: string) {
  const auth = await request<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    user: Record<string, unknown>;
    mustChangePassword?: boolean;
    hasSeenWelcome?: boolean;
  }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  const session: BackendSession = {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    expiresAt: new Date(Date.now() + auth.expiresIn * 1000).toISOString(),
  };
  const bootstrap = await loadBackendBootstrap(session.accessToken);
  return {
    session,
    bootstrap,
    mustChangePassword: auth.mustChangePassword ?? false,
    hasSeenWelcome: auth.hasSeenWelcome ?? true,
  };
}

export async function logoutFromBackend(
  accessToken: string,
  refreshToken: string,
) {
  await request(
    "/auth/logout",
    { method: "POST", body: JSON.stringify({ refreshToken }) },
    accessToken,
  );
}

export async function loadBackendBootstrap(
  accessToken: string,
): Promise<BackendBootstrap> {
  const payload = await request<Record<string, unknown>>(
    "/bootstrap",
    {},
    accessToken,
  );
  return normalizeBootstrap(payload);
}

export async function refreshSession(
  refreshToken: string,
): Promise<BackendSession> {
  const auth = await request<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  }>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
  });
  // The backend rotates the refresh token on every use (one-time-use
  // family, see AuthController.refresh) - the old one is now invalid, so
  // the caller must persist auth.refreshToken, not keep reusing the one
  // passed in here.
  return {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    expiresAt: new Date(Date.now() + auth.expiresIn * 1000).toISOString(),
  };
}

// Every request() call below takes an explicit accessToken rather than
// reading from shared state, so a 401 can't refresh itself in isolation
// - it needs the current refresh token and somewhere to persist the
// rotated session it gets back. SmartCleanProvider registers those once
// via setSessionHandlers() on mount; request() uses them to transparently
// refresh-and-retry once on a 401 instead of surfacing "Backend 401" to
// whichever screen happened to be mid-action. Previously there was no
// refresh call anywhere in the app - POST /auth/refresh existed and
// worked on the backend, but every access-token expiry (well within a
// typical shift, given the token's short TTL) just failed every
// subsequent API call with no recovery and no clear signal to re-login.
let sessionHandlers: {
  getRefreshToken: () => string | null;
  /** When the held access token expires (ISO), so it can be renewed before a request fails. */
  getExpiresAt?: () => string | null;
  onRefreshed: (session: BackendSession) => void;
  onRefreshFailed: () => void;
  /** Called on any 402 from the subscription gate. The provider refetches
   * bootstrap: a 402 means this app's idea of the plan is stale (a tier
   * changed, or the subscription lapsed, under us). Optional so existing
   * callers keep type-checking. */
  onSubscriptionBlocked?: (
    code: string | undefined,
    detail?: Record<string, unknown>,
  ) => void;
} | null = null;

export function setSessionHandlers(handlers: typeof sessionHandlers) {
  sessionHandlers = handlers;
}

/** False in a headless background task, where nothing owns the session and a caller must renew it itself. */
export function hasSessionHandlers(): boolean {
  return sessionHandlers !== null;
}

let refreshInFlight: Promise<string | null> | null = null;

// The session a refresh just produced, until the provider has re-rendered
// with it. The refresh token rotates on every use, so a second refresh (or a
// queued upload) started before that re-render must not reuse the old pair:
// the backend reads a reused refresh token as theft and revokes the family.
let rotation: { oldRefreshToken: string; session: BackendSession } | null =
  null;

function currentRefreshToken(): string | null {
  const stored = sessionHandlers?.getRefreshToken() ?? null;
  if (rotation && stored === rotation.oldRefreshToken)
    return rotation.session.refreshToken;
  return stored;
}

/** The newest access token for callers holding one captured earlier (the
 * photo uploader), which may have been rotated since. */
export function freshestAccessToken(held: string): string {
  const stored = sessionHandlers?.getRefreshToken() ?? null;
  if (rotation && stored === rotation.oldRefreshToken)
    return rotation.session.accessToken;
  return held;
}

/** Renews the access token ahead of time when it is expired or about to be, so
 * queued uploads do not start with a token the server will refuse. Returns the
 * token to use (the held one when it is still good or nothing could be done). */
export async function ensureFreshAccessToken(
  held: string,
  marginMs = 60_000,
): Promise<string> {
  const current = freshestAccessToken(held);
  const expiresAt = sessionHandlers?.getExpiresAt?.();
  const at = expiresAt ? Date.parse(expiresAt) : NaN;
  if (Number.isNaN(at) || at - Date.now() > marginMs) return current;
  if (impersonationTokens.has(current)) return current;
  return (await refreshAccessToken()) ?? current;
}

/** Attempts one refresh, de-duplicating concurrent callers so a burst of
 * 401s (several screens' requests failing around the same moment) only
 * triggers a single /auth/refresh call. Returns the new access token, or
 * null if there was nothing to refresh with or the refresh itself
 * failed - callers fall back to surfacing the original 401 in that case. */
async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const stored = sessionHandlers?.getRefreshToken() ?? null;
    const refreshToken = currentRefreshToken();
    if (!refreshToken || !stored) return null;
    try {
      const session = await refreshSession(refreshToken);
      rotation = { oldRefreshToken: stored, session };
      sessionHandlers?.onRefreshed(session);
      return session.accessToken;
    } catch (error) {
      // Only a server that says the refresh token is dead ends the session. A
      // dropped connection or a server hiccup must not sign the person out.
      // The server says a dead refresh token is 409, not 401, so any definitive 4xx counts.
      // A suspended or cancelled organisation refuses the refresh with a 402: the blocked gate explains it, so
      // the session is not wiped silently (request() has already told the store).
      if (error instanceof SubscriptionError && error.code === "subscription_inactive") return null;
      if (isDefinitiveRefreshRejection(error)) {
        sessionHandlers?.onRefreshFailed();
      }
      return null;
    }
  })();
  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

/** Tokens issued by impersonateOrganisation / refreshImpersonation. A 401 on one of these must NOT fall back to the
 * operator's own refreshed session: the retry would run the same request (say, create a person) in the operator's
 * platform tenant instead of the organisation. The caller refreshes it explicitly instead. */
const impersonationTokens = new Set<string>();

export async function request<T>(
  path: string,
  init: RequestInit = {},
  accessToken?: string,
  _isRetry = false,
  _rateRetried = false,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  // Too many requests from this address: wait out what the server asked for (a few seconds at most) and
  // read again once. Only reads are repeated; a write is never resent.
  if (response.status === 429 && !_rateRetried && (init.method ?? "GET").toUpperCase() === "GET") {
    const asked = Number(response.headers.get("Retry-After"));
    const waitMs = Math.min(Math.max(Number.isFinite(asked) ? asked : 1, 1), 5) * 1000;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    return request<T>(path, init, accessToken, _isRetry, true);
  }
  if (
    response.status === 401 &&
    accessToken &&
    !_isRetry &&
    !impersonationTokens.has(accessToken) &&
    path !== "/auth/refresh" &&
    path !== "/auth/login"
  ) {
    const newAccessToken = await refreshAccessToken();
    if (newAccessToken) {
      return request<T>(path, init, newAccessToken, true);
    }
  }
  if (!response.ok) {
    await throwForStatus(response);
  }
  // A 204 has no body (deletes, fire-and-forget logs).
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

// Backend errors come back as {"error": {"code": <http status>, "message":
// <AppError payload>, "requestId": ...}} - see
// app/core/errors.py:http_exception_handler on the backend, which wraps
// every HTTPException this way (not FastAPI's own default {"detail":
// ...} shape). <AppError payload> is itself either a plain string, or
// {"code": ..., "message": "...", "detail"?: {...}} for the AppError
// subclasses that pass one - see AppError/raise_http. A small number of
// AppErrors (currently just the geofence rejection) carry that
// structured `detail` (distanceMeters, siteLatitude, ... - see
// evaluate_geofence) for callers that want to do more than show a
// toast (e.g. render a map of how far off the device was). Mirrors the
// web client's ApiError/extractError - keep both in sync.
export class ApiError extends Error {
  detail?: Record<string, unknown>;
  status?: number;
  constructor(
    message: string,
    detail?: Record<string, unknown>,
    status?: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.detail = detail;
    this.status = status;
  }
}

async function extractError(response: Response): Promise<{
  message: string;
  code?: string;
  detail?: Record<string, unknown>;
}> {
  const body = await response.text();
  try {
    const parsed = JSON.parse(body) as {
      error?: {
        message?:
          | {
              code?: string;
              message?: string;
              detail?: Record<string, unknown>;
            }
          | string;
      };
    };
    const inner = parsed?.error?.message;
    if (typeof inner === "string") return { message: inner };
    if (inner && typeof inner.message === "string") {
      // `code` separates the two 402s - module_locked (the plan lacks
      // this feature) from subscription_inactive (the account is not in
      // good standing) - which need different messages.
      return { message: inner.message, code: inner.code, detail: inner.detail };
    }
  } catch {
    // Not JSON - fall through to the raw body below.
  }
  return { message: `Backend ${response.status}: ${body}` };
}

/** A 402 from the subscription gate. Extends ApiError rather than Error
 * so every existing `instanceof ApiError` catch keeps working. Mirrors
 * the web client's SubscriptionError - keep both in sync. */
export class SubscriptionError extends ApiError {
  /** "module_locked" | "subscription_inactive" */
  code?: string;

  constructor(
    message: string,
    code?: string,
    detail?: Record<string, unknown>,
  ) {
    super(message, detail);
    this.name = "SubscriptionError";
    this.code = code;
  }

  get isModuleLocked(): boolean {
    return this.code === "module_locked";
  }
}

/** The sentence to show when signing in fails. A suspended organisation's refusal also names who to contact. */
export function signInErrorMessage(error: unknown, fallback = "Login failed"): string {
  if (error instanceof SubscriptionError && error.code === "subscription_inactive") {
    const email = typeof error.detail?.billingEmail === "string" ? error.detail.billingEmail : null;
    return email ? `${error.message} Contact ${email} to restore access.` : error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

/** Shared non-OK handling, so any call site that cannot go through
 * request() (a FormData upload, say) still agrees about what a 402 and
 * an error envelope mean. */
async function throwForStatus(response: Response): Promise<never> {
  const { message, code, detail } = await extractError(response);
  if (response.status === 402) {
    sessionHandlers?.onSubscriptionBlocked?.(code, detail);
    throw new SubscriptionError(message, code, detail);
  }
  throw new ApiError(message, detail, response.status);
}

// ---- Tasks ----

export function updateChecklistItem(
  accessToken: string,
  taskId: string,
  itemId: string,
  patch: {
    done?: boolean;
    value?: string;
    note?: string;
    /** When the person really did it (ISO), for a change made offline and sent later. */
    actionAt?: string;
    offlineRecorded?: boolean;
  },
) {
  return request<Task>(
    `/tasks/${taskId}/checklist`,
    { method: "PATCH", body: JSON.stringify({ itemId, ...patch }) },
    accessToken,
  );
}

export function addTaskEvidence(
  accessToken: string,
  taskId: string,
  evidence: {
    /** Lets the server recognise a retry of the same photo (it records it once). */
    id?: string;
    kind: string;
    label?: string;
    /** The photo_required checklist item this photo is the proof for. */
    checklistItemId?: string;
    filePath?: string;
    liveCapture?: boolean;
    offlineOriginated?: boolean;
    /** When the photo was actually taken (ISO), which may be well before it uploads. */
    capturedAt?: string;
  },
) {
  return request<Task>(
    `/tasks/${taskId}/evidence`,
    { method: "POST", body: JSON.stringify(evidence) },
    accessToken,
  );
}

/** Start a task without scanning its area - only accepted where the
 * organisation's policy allows manual starts. */
export function startTask(
  accessToken: string,
  taskId: string,
  scan?: { qrValue: string; latitude?: number; longitude?: number },
  /** When the person really started (ISO), for a start made offline and sent later. */
  startedAt?: string,
  /** A start replayed from the offline queue: judged at `startedAt`, not at sync time. */
  offlineRecorded?: boolean,
) {
  return request<Task>(
    `/tasks/${taskId}/start`,
    // With a scan: the site QR for a site-wide task, verified server-side
    // (code match + geofence). Without one: the manual, no-scan start.
    scan
      ? {
          method: "POST",
          body: JSON.stringify({
            method: "qr",
            ...scan,
            startedAt,
            offlineRecorded,
          }),
        }
      : {
          method: "POST",
          body: JSON.stringify({
            method: "manual",
            startedAt,
            offlineRecorded,
          }),
        },
    accessToken,
  );
}

export function submitTask(
  accessToken: string,
  taskId: string,
  submittedAt?: string,
  signoff?: {
    signerName?: string;
    signature?: { strokes: number[][][]; width: number; height: number };
    /** A submission replayed from the offline queue. */
    offlineRecorded?: boolean;
  },
) {
  return request<Task>(
    `/tasks/${taskId}/submit`,
    {
      method: "POST",
      body: JSON.stringify({
        declarationAccepted: true,
        submittedAt,
        ...signoff,
      }),
    },
    accessToken,
  );
}

// ---- Corrective actions ----

export function updateCorrectiveAction(
  accessToken: string,
  actionId: string,
  payload: {
    status: "in_progress" | "awaiting_reinspection" | "closed";
    note?: string;
  },
) {
  return request<CorrectiveAction>(
    `/corrective-actions/${actionId}`,
    { method: "PATCH", body: JSON.stringify(payload) },
    accessToken,
  );
}

// ---- Incidents ----

export function createIncident(
  accessToken: string,
  payload: Record<string, unknown>,
) {
  return request<Incident>(
    "/incidents",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

// ---- Attendance ----

/** `qrValue` is required only for the "qr" method; a manual clock-in sends
 * just the site. The server authorises the method against the
 * organisation's policy. */
export interface ClockPayload {
  siteId: string;
  qrValue?: string;
  /** "geofence_auto" is set by the phone itself when it detects leaving or re-entering the site. */
  method?: "qr" | "manual" | "geofence" | "geofence_auto";
  /** For "geofence_auto": left_site | returned | shift_end. */
  reason?: string;
  latitude?: number;
  longitude?: number;
  /** For a scan made with no signal: when it really happened (ISO) and that it was offline. */
  occurredAt?: string;
  offlineRecorded?: boolean;
}

/** One location heartbeat while clocked in. The server decides whether it is on site. */
export interface PresenceSamplePayload {
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  source: "native_bg" | "native_fg";
  /** What the phone says about its own location access. */
  permission: "always" | "foreground" | "denied" | "off" | "unknown";
  mocked?: boolean;
  /** ISO time the fix was taken, for samples that waited for a connection. */
  capturedAt: string;
}

export function sendPresence(accessToken: string, samples: PresenceSamplePayload[]) {
  return request<{ recorded: number; reopened: boolean }>(
    "/attendance/presence",
    { method: "POST", body: JSON.stringify({ samples }) },
    accessToken,
  );
}

export function clockIn(accessToken: string, payload: ClockPayload) {
  return request<Record<string, unknown>>(
    "/attendance/clock-in",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

export function clockOut(accessToken: string, payload: ClockPayload) {
  return request<Record<string, unknown>>(
    "/attendance/clock-out",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

export interface AttendanceDay {
  id: string;
  userId: string;
  siteId: string;
  siteName?: string;
  workDate: string;
  clockInAt?: string;
  clockOutAt?: string;
  workedMinutes?: number;
  expectedStart?: string;
  expectedEnd?: string;
  exceptions: string[];
  approvalState: string;
}

/** The caller's own computed attendance days ("YYYY-MM-DD" start/end,
 * inclusive, max 62 days) - worked minutes and exceptions per day, for
 * the performance-profile PDF's attendance section. Self-service: the
 * backend always scopes this to whoever the access token belongs to. */
export function getMyAttendanceDays(
  accessToken: string,
  start: string,
  end: string,
) {
  return request<AttendanceDay[]>(
    `/attendance/my-history?start=${start}&end=${end}`,
    {},
    accessToken,
  );
}

/** One stretch on site within a day. */
export interface TimesheetSegment {
  id: string;
  startedAt: string;
  endedAt?: string | null;
  startMethod?: string | null;
  endMethod?: string | null;
  endReason?: string | null;
}

/** One manager correction to a day, kept with its reason. */
export interface TimesheetAmendment {
  id: string;
  field: "clock_in_at" | "clock_out_at";
  previousValue?: string | null;
  newValue?: string | null;
  reason: string;
  actorName?: string | null;
  createdAt: string;
}

/** One person's day on the manager timesheet. The server sends null (not absent) for a time that has not happened. */
export interface TimesheetDay {
  id: string;
  userId: string;
  userName?: string | null;
  siteId: string;
  siteName?: string | null;
  /** Local calendar day, "YYYY-MM-DD". */
  workDate: string;
  clockInAt?: string | null;
  clockOutAt?: string | null;
  /** null while the day is still open, deliberately not 0. */
  workedMinutes?: number | null;
  expectedStart?: string | null;
  expectedEnd?: string | null;
  /** The server's own comparison with the schedule, in minutes; absent on days recorded before it was kept. */
  bookingId?: string | null;
  scheduledMinutes?: number | null;
  lateMinutes?: number | null;
  earlyLeaveMinutes?: number | null;
  overtimeMinutes?: number | null;
  exceptions: string[];
  /** scanned | auto_closed | amended */
  source?: string;
  /** qr | manual | geofence */
  clockInMethod?: string | null;
  clockOutMethod?: string | null;
  approvalState: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  amendments?: TimesheetAmendment[];
  segments?: TimesheetSegment[];
}

export interface AttendanceTimesheet {
  days: TimesheetDay[];
  /** Per-user worked minutes over the range, summed server-side. */
  totals: Record<string, number>;
  periodStart: string;
  periodEnd: string;
}

/** Computed hours, flags and approval state for the people the caller manages ("YYYY-MM-DD", inclusive). Every figure is
 * summed server-side, so this screen and the web timesheet never disagree. Managers and supervisors only. */
export function getAttendanceTimesheet(accessToken: string, start: string, end: string, siteId?: string) {
  const site = siteId ? `&siteId=${encodeURIComponent(siteId)}` : "";
  return request<AttendanceTimesheet>(
    `/attendance/timesheet?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}${site}`,
    {},
    accessToken,
  );
}

/** One booking beside what happened, from GET /attendance/vs-schedule. */
export type ScheduleStatus = "on_time" | "late" | "early_leave" | "in_progress" | "on_leave" | "site_closed" | "no_show" | "upcoming";

export interface ScheduleComparison {
  bookingId: string;
  userId: string;
  siteId: string;
  /** "YYYY-MM-DD". */
  date: string;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  dayId: string | null;
  clockInAt: string | null;
  clockOutAt: string | null;
  workedMinutes: number | null;
  scheduledMinutes: number | null;
  lateMinutes: number | null;
  earlyLeaveMinutes: number | null;
  overtimeMinutes: number | null;
  exceptions: string[];
  status: ScheduleStatus;
}

/** Every booking in the range beside what the person actually did: late, early leave, overtime, no-show or leave.
 * Worked out by the server, so the apps never disagree. Staff see their own; managers see their sites'. */
export function getAttendanceVsSchedule(
  accessToken: string,
  start: string,
  end: string,
  options: { siteId?: string; personId?: string } = {},
) {
  const site = options.siteId ? `&siteId=${encodeURIComponent(options.siteId)}` : "";
  const person = options.personId ? `&personId=${encodeURIComponent(options.personId)}` : "";
  return request<ScheduleComparison[]>(
    `/attendance/vs-schedule?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}${site}${person}`,
    {},
    accessToken,
  );
}

// ---- Device health ----

/** One battery sample from this device - reported at clock-in/out and
 * periodically while the app is open (see useDeviceHealthReporting).
 * Self-service: the backend always writes against whoever the access
 * token belongs to, so there's nothing else to pass. */
export function reportDeviceHealth(
  accessToken: string,
  payload: {
    batteryLevel: number;
    isCharging: boolean;
    deviceModel?: string;
    osVersion?: string;
  },
) {
  return request<Record<string, unknown>>(
    "/device-health/report",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

export interface DeviceHealthTeamEntry {
  userId: string;
  userName: string;
  batteryLevel: number;
  isCharging: boolean;
  deviceModel?: string;
  osVersion?: string;
  reportedAt: string;
}

/** The latest known battery reading for each person on the caller's
 * roster - org_admin/operations_manager/site_manager/supervisor only,
 * same audience as attendance/timesheet. */
export function getDeviceHealthTeam(accessToken: string) {
  return request<DeviceHealthTeamEntry[]>(
    "/device-health/team",
    {},
    accessToken,
  );
}

// ---- Hourly compliance ----

// Mirrors the web client's smartclean/api.ts hourly-compliance section -
// keep both in sync with app/controllers/hourly_compliance.py on the
// backend. Only the two calls a cleaner actually needs on mobile are
// exposed here (list assignments/checks, record a check); verifying,
// disputing, assigning, and reviewing stay supervisor-only desktop
// actions and aren't wired into this app.

export interface HourlyComplianceCheck {
  id: string;
  siteId: string;
  itemId: string;
  checkDate: string;
  timeSlot: string;
  status: "ok" | "warn" | "fail";
  note: string | null;
  checkedBy: string | null;
  checkedAt: string;
  verificationStatus: "pending" | "verified" | "disputed";
  verifiedBy: string | null;
  verifiedAt: string | null;
  verificationNote: string | null;
}

export function listHourlyComplianceChecks(
  accessToken: string,
  siteId: string,
  checkDate: string,
) {
  return request<HourlyComplianceCheck[]>(
    `/hourly-compliance?siteId=${encodeURIComponent(siteId)}&checkDate=${encodeURIComponent(checkDate)}`,
    {},
    accessToken,
  );
}

export function recordHourlyComplianceCheck(
  accessToken: string,
  payload: {
    siteId: string;
    itemId: string;
    checkDate: string;
    timeSlot: string;
    status: "ok" | "warn" | "fail";
    note?: string;
  },
) {
  return request<HourlyComplianceCheck>(
    "/hourly-compliance",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

export interface HourlyComplianceAssignment {
  id: string;
  siteId: string;
  itemId: string;
  assignmentDate: string;
  assigneeId: string;
  assignedBy: string;
  assignedAt: string;
}

export function listHourlyComplianceAssignments(
  accessToken: string,
  siteId: string,
  assignmentDate: string,
) {
  return request<HourlyComplianceAssignment[]>(
    `/hourly-compliance/assignment?siteId=${encodeURIComponent(siteId)}&assignmentDate=${encodeURIComponent(assignmentDate)}`,
    {},
    accessToken,
  );
}

// ---- QR / codes ----

export function resolveQr(
  accessToken: string,
  value: string,
  latitude?: number,
  longitude?: number,
  confirmClaim?: boolean,
  /** A scan replayed from the offline queue: when the person really scanned (ISO). */
  replay?: { actionAt: string; offlineRecorded: boolean },
) {
  return request<Record<string, unknown>>(
    "/codes/resolve",
    {
      method: "POST",
      body: JSON.stringify({
        value,
        latitude,
        longitude,
        confirmClaim,
        ...replay,
      }),
    },
    accessToken,
  );
}

// ---- Waiter table sessions ----

/** A waiter asks the waiter who serves a table to share it (split it and give them a part). */
export function askToSplitTable(accessToken: string, payload: { value: string; section?: string | null }) {
  return request<TableSplitRequestRecord>(
    "/table-sessions/split-requests",
    { method: "POST", body: JSON.stringify({ value: payload.value, section: payload.section ?? undefined }) },
    accessToken,
  );
}

export function getTableSplitRequest(accessToken: string, requestId: string) {
  return request<TableSplitRequestRecord>(`/table-sessions/split-requests/${encodeURIComponent(requestId)}`, {}, accessToken);
}

/** The serving waiter's answer: accept splits the table and gives the asker the new part. */
export function decideTableSplitRequest(accessToken: string, requestId: string, accept: boolean) {
  return request<TableSplitRequestRecord>(
    `/table-sessions/split-requests/${encodeURIComponent(requestId)}/decision`,
    { method: "POST", body: JSON.stringify({ accept }) },
    accessToken,
  );
}

export function cancelTableSplitRequest(accessToken: string, requestId: string) {
  return request<TableSplitRequestRecord>(
    `/table-sessions/split-requests/${encodeURIComponent(requestId)}/cancel`,
    { method: "POST" },
    accessToken,
  );
}

/** Split a table into parts while serving it: `sections` is how many live parts it should have in all (2 to 4). */
export function splitTableSession(accessToken: string, sessionId: string, sections: number) {
  return request<TableSession[]>(
    `/table-sessions/${sessionId}/split`,
    { method: "POST", body: JSON.stringify({ sections }) },
    accessToken,
  );
}

/** Put a split table back together (only when the other parts are empty and yours). */
export function mergeTableSession(accessToken: string, sessionId: string) {
  return request<TableSession>(`/table-sessions/${sessionId}/merge`, { method: "POST" }, accessToken);
}

/** Give this table, or this part of a split table, to a colleague clocked in at the same site. */
export function handOverTableSession(accessToken: string, sessionId: string, waiterId: string) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/handover`,
    { method: "POST", body: JSON.stringify({ waiterId }) },
    accessToken,
  );
}

/** The waiters clocked in at a site who could take over a table. */
export function getTableColleagues(accessToken: string, siteId: string) {
  return request<{ id: string; name: string | null }[]>(
    `/table-sessions/colleagues?siteId=${encodeURIComponent(siteId)}`,
    {},
    accessToken,
  );
}

export function claimTableSession(
  accessToken: string,
  payload: {
    value: string;
    confirmTakeover?: boolean;
    takeoverReason?: string;
    takeoverNote?: string;
    section?: string;
  },
) {
  return request<TableSessionClaimResult>(
    "/table-sessions/claim",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

export function listTableSessions(accessToken: string, activeOnly = false) {
  return request<TableSession[]>(
    `/table-sessions${activeOnly ? "?activeOnly=true" : ""}`,
    {},
    accessToken,
  );
}

/** A table a guest is asking from that no waiter has claimed. */
export interface WaitingTable {
  locationId: string;
  name: string;
  since: string;
  kinds: string[];
  respondingByName: string | null;
  mine: boolean;
}

export function listWaitingTables(accessToken: string) {
  return request<WaitingTable[]>("/table-sessions/waiting", {}, accessToken);
}

/** "I'm going": tells the others. Claiming still needs the table's QR. */
export function goingToTable(accessToken: string, locationId: string) {
  return request<{ outcome: string; message: string }>(
    `/table-sessions/waiting/${encodeURIComponent(locationId)}/going`,
    { method: "POST" },
    accessToken,
  );
}

export interface LinkedWatch {
  id: string;
  name: string;
  linkedAt: string;
  lastSeenAt: string | null;
}

export function listWatches(accessToken: string) {
  return request<LinkedWatch[]>("/wearables/devices", {}, accessToken);
}

export function linkWatch(accessToken: string, code: string) {
  return request<{ linked: boolean; name: string }>(
    "/wearables/link/approve",
    { method: "POST", body: JSON.stringify({ code }) },
    accessToken,
  );
}

export function removeWatch(accessToken: string, id: string) {
  return request<{ removed: boolean }>(`/wearables/devices/${encodeURIComponent(id)}`, { method: "DELETE" }, accessToken);
}

/** The tables this waiter served in a period, each with its full timeline (newest first). */
export function getMyTableHistory(
  accessToken: string,
  params: { fromDate?: string; toDate?: string } = {},
) {
  const query = new URLSearchParams({ limit: "200" });
  if (params.fromDate) query.set("fromDate", params.fromDate);
  if (params.toDate) query.set("toDate", params.toDate);
  return request<TableHistory>(`/table-sessions/history?${query.toString()}`, {}, accessToken);
}

/** Every open table on the manager's sites, with its risk level and waiter. */
export function getTableOverview(accessToken: string, siteId?: string) {
  const suffix = siteId ? `?siteId=${encodeURIComponent(siteId)}` : "";
  return request<TableOverview>(`/table-sessions/overview${suffix}`, {}, accessToken);
}

/** Table service analytics for managers and supervisors: volume, speed, ratings, money and menu for a period. */
export function getTableAnalytics(
  accessToken: string,
  params: { fromDate?: string; toDate?: string; siteId?: string } = {},
) {
  const query = new URLSearchParams();
  if (params.fromDate) query.set("fromDate", params.fromDate);
  if (params.toDate) query.set("toDate", params.toDate);
  if (params.siteId) query.set("siteId", params.siteId);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request<TableAnalytics>(`/table-sessions/reports/analytics${suffix}`, {}, accessToken);
}

/** What a notification about a table should open: its session, or why there is none (unclaimed, with someone else, gone). */
export async function resolveTable(accessToken: string, ref: string): Promise<TableResolve> {
  try {
    return await request<TableResolve>(`/table-sessions/resolve/${encodeURIComponent(ref)}`, {}, accessToken);
  } catch (error) {
    // A server that does not have this lookup yet answers a bare "Not Found" (an unknown address, not a missing
    // table). Open the session the old way so the app keeps working until the server catches up.
    if (error instanceof ApiError && error.status === 404 && error.message === "Not Found") {
      return { state: "session", session: await getTableSession(accessToken, ref), requests: [] };
    }
    throw error;
  }
}

export function getTableSession(accessToken: string, sessionId: string) {
  return request<TableSession>(`/table-sessions/${sessionId}`, {}, accessToken);
}

/** A waiter's own aggregate rating (average + count) from customer
 * post-session ratings - see the Profile screen's "Your rating" stat.
 * Never returns anything finer than the aggregate - see the backend's
 * TableRatingSummaryResponse for why. */
export function getMyRatingSummary(accessToken: string) {
  return request<TableRatingSummary>(
    "/table-sessions/my-rating-summary",
    {},
    accessToken,
  );
}

export function confirmTableSessionClean(
  accessToken: string,
  sessionId: string,
  clean: boolean,
) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/clean-confirm`,
    { method: "POST", body: JSON.stringify({ clean }) },
    accessToken,
  );
}

export function refreshTableSessionToken(
  accessToken: string,
  sessionId: string,
) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/refresh-token`,
    { method: "POST" },
    accessToken,
  );
}

export function endTableSession(
  accessToken: string,
  sessionId: string,
  payload: { reason: WaiterSessionEndReason; note?: string },
) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/end`,
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

/** "I have been to this table" - clears the not-attended marker. */
export function attendTableSession(accessToken: string, sessionId: string) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/attend`,
    { method: "POST" },
    accessToken,
  );
}

/** The waiter brings the bill without the customer asking - starts the
 * same bill-reminder cycle a customer's bill request does. */
export function presentTableSessionBill(
  accessToken: string,
  sessionId: string,
) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/present-bill`,
    { method: "POST" },
    accessToken,
  );
}

export function confirmTableSessionBillPaid(
  accessToken: string,
  sessionId: string,
  note?: string,
  paymentMethod?: "cash" | "card" | "eft" | "other",
) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/confirm-bill-paid`,
    { method: "POST", body: JSON.stringify({ note, paymentMethod }) },
    accessToken,
  );
}

export function snoozeTableSessionBill(
  accessToken: string,
  sessionId: string,
  note: string,
) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/snooze-bill`,
    { method: "POST", body: JSON.stringify({ note }) },
    accessToken,
  );
}

export function getPendingTableOrders(accessToken: string) {
  return request<PendingTableOrder[]>(
    "/table-service/orders/pending",
    {},
    accessToken,
  );
}

export function getSessionOrders(accessToken: string, sessionId: string) {
  return request<TableSessionOrders>(
    `/table-service/sessions/${sessionId}/orders`,
    {},
    accessToken,
  );
}

export function getPrepOrders(accessToken: string) {
  return request<PrepState>("/table-service/prep", {}, accessToken);
}

export function startPrep(accessToken: string, ticketId: string) {
  return request<PrepTicket>(`/table-service/prep/${ticketId}/start`, { method: "POST" }, accessToken);
}

export function markPrepReady(accessToken: string, ticketId: string) {
  return request<PrepTicket>(`/table-service/prep/${ticketId}/ready`, { method: "POST" }, accessToken);
}

export interface ItemsBody {
  clientToken: string;
  lines: { itemId: string; qty: number; optionIds: string[]; note?: string; course?: number; hold?: boolean }[];
  guestId?: string;
  rush?: boolean;
  name?: string;
}

export function fireOrder(accessToken: string, orderId: string, course: number | null) {
  return request<TableOrder>(`/table-service/orders/${orderId}/fire`, { method: "POST", body: JSON.stringify({ course }) }, accessToken);
}

export function getTakeawayOrders(accessToken: string, siteId: string) {
  return request<TakeawayOrder[]>(`/pos/sites/${siteId}/takeaway`, {}, accessToken);
}

export function getRecipes(accessToken: string, siteId: string) {
  return request<RecipeSetup>(`/table-service/sites/${siteId}/recipes`, {}, accessToken);
}

export function saveRecipeSettings(accessToken: string, siteId: string, body: { enabled: boolean; stations: Record<string, string | null> }) {
  return request<RecipeSetup>(`/table-service/sites/${siteId}/recipes/settings`, { method: "PUT", body: JSON.stringify(body) }, accessToken);
}

export function saveRecipe(accessToken: string, itemId: string, lines: RecipeLine[]) {
  return request<{ id: string }>(`/table-service/menu/items/${itemId}/recipe`, { method: "PUT", body: JSON.stringify({ lines }) }, accessToken);
}

export function getWasteOptions(accessToken: string, siteId: string) {
  return request<WasteOptions>(`/table-service/sites/${siteId}/waste`, {}, accessToken);
}

export function logWaste(accessToken: string, siteId: string, entry: WasteEntry) {
  return request<{ logged: boolean }>(`/table-service/sites/${siteId}/waste`, { method: "POST", body: JSON.stringify(entry) }, accessToken);
}

export function getTakeawayMenu(accessToken: string, siteId: string) {
  return request<AddItemsMenu>(`/pos/sites/${siteId}/takeaway-menu`, {}, accessToken);
}

export function createTakeawayOrder(accessToken: string, siteId: string, body: ItemsBody) {
  return request<TakeawayOrder>(`/pos/sites/${siteId}/takeaway`, { method: "POST", body: JSON.stringify(body) }, accessToken);
}

export function takeawayAction(accessToken: string, orderId: string, action: "add" | "close" | "cancel", body: ItemsBody | { method: string } | { reason: string }) {
  return request<TakeawayOrder>(`/pos/takeaway/${orderId}/${action}`, { method: "POST", body: JSON.stringify(body) }, accessToken);
}

export function getCheckout(accessToken: string, kind: "table" | "takeaway", id: string) {
  return request<CheckoutView>(`/pos/checkout/${kind}/${id}`, {}, accessToken);
}

export function checkoutAction(accessToken: string, kind: "table" | "takeaway", id: string, action: string, body: Record<string, unknown>) {
  return request<CheckoutView>(`/pos/checkout/${kind}/${id}/${action}`, { method: "POST", body: JSON.stringify(body) }, accessToken);
}

export function getBills(accessToken: string, siteId: string, query: string) {
  return request<BillSummary[]>(`/pos/sites/${siteId}/bills?q=${encodeURIComponent(query)}`, {}, accessToken);
}

export function getBill(accessToken: string, billId: string) {
  return request<BillRecord>(`/pos/bills/${billId}`, {}, accessToken);
}

export function billAction(accessToken: string, billId: string, action: "printed" | "email" | "credit", body: Record<string, unknown>) {
  return request<BillRecord>(`/pos/bills/${billId}/${action}`, { method: "POST", body: JSON.stringify(body) }, accessToken);
}

/** An order saved on the phone while there was no connection, sent as it was made. */
export function sendQueuedOrder(accessToken: string, path: string, body: Record<string, unknown>) {
  return request<unknown>(path, { method: "POST", body: JSON.stringify(body) }, accessToken);
}

export function getCash(accessToken: string, siteId: string) {
  return request<CashState>(`/pos/sites/${siteId}/cash`, {}, accessToken);
}

export function cashAction(accessToken: string, siteId: string, action: string, body: Record<string, unknown>) {
  return request<CashState>(`/pos/sites/${siteId}/cash/${action}`, { method: "POST", body: JSON.stringify(body) }, accessToken);
}

export function getAddItemsMenu(accessToken: string, sessionId: string) {
  return request<AddItemsMenu>(`/table-service/sessions/${sessionId}/add-items`, {}, accessToken);
}

export function addTableItems(
  accessToken: string,
  sessionId: string,
  body: ItemsBody,
) {
  return request<TableOrder>(`/table-service/sessions/${sessionId}/orders`, { method: "POST", body: JSON.stringify(body) }, accessToken);
}

export function decideTableOrder(
  accessToken: string,
  orderId: string,
  body: {
    action: "accept_all" | "decline_all" | "review";
    reason?: string;
    lines?: TableOrderLineDecision[];
  },
) {
  return request<TableOrder>(
    `/table-service/orders/${orderId}/decision`,
    { method: "POST", body: JSON.stringify(body) },
    accessToken,
  );
}

export function voidTableOrderLine(
  accessToken: string,
  lineId: string,
  reason?: string,
) {
  return request<TableOrder>(
    `/table-service/orders/lines/${lineId}/void`,
    { method: "POST", body: JSON.stringify({ reason }) },
    accessToken,
  );
}

/** Answer every waiting request of one kind on a table at once (the folded "x17" card). */
export function acknowledgeTableRequestsOfKind(accessToken: string, sessionId: string, kind: string, note?: string) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/requests/acknowledge-kind`,
    { method: "POST", body: JSON.stringify({ kind, note }) },
    accessToken,
  );
}

export function acknowledgeTableRequest(
  accessToken: string,
  sessionId: string,
  requestId: string,
  note?: string,
) {
  return request<TableSession>(
    `/table-sessions/${sessionId}/requests/${requestId}/acknowledge`,
    { method: "POST", body: JSON.stringify({ note }) },
    accessToken,
  );
}

// ---- Tenant / branding ----

/** Unauthenticated - for the login/splash screens, which need this
 * deployment's branding before anyone has signed in. See the backend's
 * TenantController.get_public_branding. */
export function getPublicTenantBranding() {
  return request<Tenant>("/tenant/public-branding", {});
}

/** "Forgot password", step 1 - emails a 6-digit code the user types
 * back into the app (see confirmPasswordResetOtp), rather than the web
 * login screen's emailed link: a mobile app has no clean way to open a
 * deep link back into itself mid-flow the way a browser tab can. Same
 * deliberately-vague response either way - see AuthController.
 * request_password_reset_otp, which never reveals whether the email
 * matched an account. */
export function requestPasswordResetOtp(email: string) {
  return request<{ success: boolean; message: string }>(
    "/auth/password-reset/otp/request",
    {
      method: "POST",
      body: JSON.stringify({ email }),
    },
  );
}

/** "Forgot password", step 2 - verifies the emailed code and sets the
 * new password in one call. The code is short-lived (10 min), single-use
 * and locks out after 5 wrong guesses - see AuthController.
 * confirm_password_reset_otp. A wrong email and a wrong/expired code
 * come back as the same error, so the UI shouldn't try to tell them
 * apart either. */
export function confirmPasswordResetOtp(
  email: string,
  code: string,
  password: string,
) {
  return request<{ success: boolean }>("/auth/password-reset/otp/verify", {
    method: "POST",
    body: JSON.stringify({ email, code, password }),
  });
}

export function getTenant(accessToken: string) {
  return request<Tenant>("/tenant", {}, accessToken);
}

// ---- Users ----

export function updateUser(
  accessToken: string,
  userId: string,
  payload: Record<string, unknown>,
) {
  return request<Record<string, unknown>>(
    `/users/${userId}`,
    { method: "PUT", body: JSON.stringify(payload) },
    accessToken,
  );
}

/** Every user record of the organisation the token belongs to, as the backend stores it (raw, so a save can send
 * back every field it does not touch: the backend replaces the whole record on PUT). */
export async function listUserRecords(
  accessToken: string,
): Promise<Record<string, unknown>[]> {
  const all: Record<string, unknown>[] = [];
  for (let page = 1; page <= 50; page++) {
    const result = await request<{
      items: Record<string, unknown>[];
      total: number;
    }>(`/users?page=${page}&pageSize=100`, {}, accessToken);
    all.push(...result.items);
    if (all.length >= result.total || result.items.length === 0) break;
  }
  return all;
}

export function deleteUser(accessToken: string, userId: string) {
  return request<{ success: boolean }>(
    `/users/${userId}`,
    { method: "DELETE" },
    accessToken,
  );
}

export function unlockUser(accessToken: string, userId: string) {
  return request<Record<string, unknown>>(
    `/users/${userId}/unlock`,
    { method: "POST" },
    accessToken,
  );
}

export function inviteStaff(
  accessToken: string,
  userId: string,
  siteId?: string,
) {
  return request<{ success: boolean; email: string }>(
    `/users/${userId}/invite`,
    { method: "POST", body: JSON.stringify({ siteId: siteId ?? null }) },
    accessToken,
  );
}

/** A user as the platform operator's roster lists it (GET /platform/organisations/{id}/users, read-only). */
export interface OrganisationUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  lastLogin: string | null;
  createdAt: string | null;
}

export function listOrganisationUsers(accessToken: string, tenantId: string) {
  return request<OrganisationUser[]>(
    `/platform/organisations/${tenantId}/users`,
    {},
    accessToken,
  );
}

/** Builds a backend UserRecord payload from a DemoUser plus any overrides, filling required
 * fields the mobile app doesn't track (username, status) with sensible defaults. */
export function toUserRecord(
  user: DemoUser,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: user.id,
    username: user.email ?? user.id,
    displayName: user.name,
    email: user.email ?? `${user.id}@smartclean.local`,
    role: user.role,
    // Must match the backend's exact status string (case-sensitive - see
    // UserController.update_user's self-service check, and
    // AuthController.login, which both compare against "Active" exactly).
    // This was "active" (lowercase) until now, which meant every
    // self-service update from this app - including the profile photo
    // upload above - silently 403'd: is_self_service compares
    // str(record["status"]) != target.status, and "active" != "Active"
    // unconditionally.
    status: "Active",
    profilePhotoDataUrl: user.profilePhotoDataUrl,
    phone: user.phone,
    siteIds: user.siteIds,
    // The backend replaces the whole stored profile on every save, so a save
    // that leaves this out (a photo upload, say) would wipe the alert choices.
    notificationPrefs: user.notificationPrefs,
    ...overrides,
  };
}

// ---- Uploads ----

export async function uploadImage(
  accessToken: string,
  uri: string,
  filename: string,
  mimeType = "image/jpeg",
): Promise<string> {
  const send = (token: string) => {
    // A FormData body is consumed by the send, so each attempt builds its own.
    const form = new FormData();
    // React Native's fetch/FormData accepts { uri, name, type } file parts.
    form.append("file", {
      uri,
      name: filename,
      type: mimeType,
    } as unknown as Blob);
    return fetch(`${API_BASE_URL}/upload/images`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  };
  // Renew first when the token is about to lapse, so the first attempt rarely meets a 401.
  let response = await send(await ensureFreshAccessToken(accessToken));
  // Cannot go through request() (it forces application/json), so it refreshes
  // an expired access token and retries once the same way request() does.
  if (response.status === 401) {
    const renewed = await refreshAccessToken();
    if (renewed) response = await send(renewed);
  }
  // /upload/images is a core module, so a 402 here
  // means the subscription itself is inactive rather than a locked
  // feature - either way it must not surface as "Backend 402".
  if (!response.ok) {
    await throwForStatus(response);
  }
  const data = (await response.json()) as { filePath: string };
  return data.filePath;
}

// ---- Site layout (Enterprise-only "site_layout" module) ----

/** Whole-site PATCH. Note update_site does a SHALLOW merge at the
 * `geofence` key on the backend (see SiteController.update_site) - a
 * `spaceProfile` patch REPLACES the entire spaceProfile object, it does
 * not deep-merge per floor. Callers that want to change one floor must
 * send back the complete `floors` array (every floor, not just the
 * changed one) - see updateFloorPlanImage below, which does exactly
 * that. */
export function updateSite(
  accessToken: string,
  siteId: string,
  payload: Record<string, unknown>,
) {
  return request<Site>(
    `/sites/${siteId}`,
    { method: "PATCH", body: JSON.stringify(payload) },
    accessToken,
  );
}

/** Sets (or replaces) one floor's backdrop image, preserving every other
 * floor's data - the read-modify-write the shallow-merge gotcha above
 * requires. `site` must be the caller's current, already-loaded Site
 * (from state.sites), not refetched here, since there is no GET
 * /sites/{id} single-site endpoint on this app's surface. */
export function updateFloorPlanImage(
  accessToken: string,
  site: Site,
  floorId: string,
  planImage: SiteFloorPlanImage,
) {
  const floors = (site.profile?.floors ?? []).map((floor) =>
    floor.id === floorId ? { ...floor, planImage } : floor,
  );
  return updateSite(accessToken, site.id, {
    geofence: { spaceProfile: { floors, updatedAt: new Date().toISOString() } },
  });
}

/** Emails a report (a PDF made on the phone) to up to five addresses. Managers and supervisors only. */
export function emailReport(
  accessToken: string,
  payload: { recipients: string[]; reportName: string; siteName: string; note?: string; pdfBase64: string },
) {
  return request<{ sent: number }>(
    "/reports/email",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

export function updateLocationPosition(
  accessToken: string,
  locationId: string,
  payload: {
    x: number;
    y: number;
    w: number;
    h: number;
    rotation?: number;
    points?: LocationLayoutPoint[];
  },
) {
  return request<Location>(
    `/site-layout/locations/${locationId}/position`,
    { method: "PATCH", body: JSON.stringify(payload) },
    accessToken,
  );
}

export type LocationLiveStatusValue =
  | "incident_open"
  | "overdue"
  | "in_progress"
  | "awaiting_review"
  | "clean"
  | "no_data";

/** What is going on in one room right now (the live floor plan). */
export interface LocationLiveStatus {
  locationId: string;
  status: LocationLiveStatusValue;
  taskId: string | null;
  incidentId: string | null;
  detail: string | null;
  openTasks?: number | null;
  assignees?: string[] | null;
  /** People with a task in progress in this room right now. */
  workingNow?: string[] | null;
  lastCleanedAt?: string | null;
}

export interface SiteLayoutStatusResponse {
  siteId: string;
  computedAt: string;
  statuses: LocationLiveStatus[];
}

/** Every room's live status for one site: managers, on organisations with the site layout module. */
export function getSiteLayoutStatus(accessToken: string, siteId: string) {
  return request<SiteLayoutStatusResponse>(
    `/site-layout/sites/${siteId}/status`,
    { method: "GET" },
    accessToken,
  );
}

function normalizeBootstrap(
  payload: Record<string, unknown>,
): BackendBootstrap {
  return {
    user: normalizeUser(payload.user as Record<string, unknown>),
    tenants: list(payload.tenants) as unknown as Tenant[],
    // Passed through as-is: the server already sends camelCase and the
    // RESOLVED module list, so there is nothing to derive here.
    subscription: payload.subscription as SubscriptionState | undefined,
    tagColors: (payload.tagColors as Record<string, string> | undefined) ?? {},
    staffRoles: list(payload.staffRoles) as unknown as StaffRole[],
    homeLayout: payload.homeLayout as ServerHomeLayouts | null | undefined,
    users: list(payload.users).map(normalizeUser),
    sites: list(payload.sites).map((site) => ({
      clientId: "",
      geofenceRadius: Number(
        (site.geofence as { radiusMeters?: unknown } | undefined)
          ?.radiusMeters ?? 0,
      ),
      ...site,
    })) as unknown as Site[],
    locations: list(payload.locations) as unknown as Location[],
    qrCodes: list(payload.qrCodes) as unknown as QrCode[],
    tasks: list(payload.tasks).map((task) => ({
      // Formatted here rather than at each "Due {dueTime}" render site:
      // this used to be String(...) of a raw ISO timestamp, which is
      // exactly what Home/Shifts/task detail then printed. Time only -
      // a task list is already grouped by day.
      // A task with a work window reads "08:00 - 10:00"; otherwise its deadline.
      dueTime: task.hasTimeRange
        ? `${formatTime(task.scheduledAt as string | undefined)} - ${formatTime(task.dueAt as string | undefined)}`
        : formatTime(
            (task.dueTime ?? task.dueAt ?? task.scheduledAt) as
              string | undefined,
          ),
      estimatedMinutes: Number(task.estimatedMinutes ?? 30),
      ...task,
      evidence: list(task.evidence).map((evidence) => ({
        imgSeed: 0,
        ...evidence,
      })),
    })) as unknown as Task[],
    inspections: list(payload.inspections) as unknown as Inspection[],
    correctiveActions: list(
      payload.correctiveActions,
    ) as unknown as CorrectiveAction[],
    incidents: list(payload.incidents) as unknown as Incident[],
    notifications: list(payload.notifications).map((notification) => ({
      kind: String(notification.kind ?? notification.category ?? "system"),
      text: String(notification.text ?? notification.message ?? ""),
      channel: "in_app",
      ...notification,
    })) as unknown as Notification[],
    attendance:
      (payload.attendance as Record<
        string,
        { clockedInAt?: string; siteId?: string }
      >) ?? {},
    turnovers: list(payload.turnovers) as unknown as AirbnbTurnover[],
    stock: list(payload.stock) as unknown as StockItem[],
    assets: list(payload.assets).map((asset) => ({
      id: String(asset.id ?? asset.uid ?? asset.tag ?? ""),
      tag: String(asset.tag ?? asset.uid ?? ""),
      siteId: String(asset.siteId ?? ""),
      location: String(asset.location ?? asset.locationId ?? ""),
      condition: "good",
      available: true,
      history: [],
      ...asset,
    })) as unknown as Asset[],
  };
}

function normalizeUser(raw: Record<string, unknown>): DemoUser {
  const name = String(
    raw.name ?? raw.displayName ?? raw.username ?? "Team member",
  );
  return {
    // Spread raw first so fields this function doesn't explicitly list
    // (e.g. phone) survive - previously this only picked 6 known fields
    // and silently dropped everything else the backend sent, the same
    // gap the web client's normalizeUser had before it was fixed.
    ...(raw as unknown as Partial<DemoUser>),
    id: String(raw.id),
    name,
    role: String(raw.role ?? "cleaner") as DemoUser["role"],
    initials: String(raw.initials ?? initials(name)),
    siteIds: Array.isArray(raw.siteIds) ? raw.siteIds.map(String) : [],
    email: raw.email ? String(raw.email) : undefined,
    profilePhotoDataUrl: raw.profilePhotoDataUrl
      ? String(raw.profilePhotoDataUrl)
      : undefined,
  };
}

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "S3"
  );
}

// ---- Notifications ----

export function markNotificationRead(
  accessToken: string,
  notificationId: string,
) {
  return request<Record<string, unknown>>(
    `/notifications/${notificationId}/read`,
    { method: "PATCH" },
    accessToken,
  );
}

// ---- Push notifications ----
// Mirrors app.api.v1.push / app.controllers.push on the backend.

export function registerPushToken(
  accessToken: string,
  token: string,
  platform: string,
  capabilities: string[] = [],
) {
  return request<{ registered: boolean }>(
    "/push-tokens",
    { method: "POST", body: JSON.stringify({ token, platform, capabilities }) },
    accessToken,
  );
}

export function unregisterPushToken(accessToken: string, token: string) {
  return request<{ unregistered: boolean }>(
    "/push-tokens",
    { method: "DELETE", body: JSON.stringify({ token }) },
    accessToken,
  );
}

// ---- Platform: notification analytics ----
export type NotificationInsight = {
  id: string;
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  recommendation: string;
};
export type NotificationGuardSettings = {
  enabled: boolean;
  dedupeWindowMinutes: number;
  pushPerRecipientPerHour: number;
  bounds: { key: string; default: number; min: number; max: number; label: string }[];
};
export type NotificationOverview = {
  days: number;
  since: string;
  bucket: "hour" | "day";
  totals: {
    total: number;
    targeted: number;
    broadcast: number;
    recipients: number;
    perHour: number;
    readRate: number | null;
    previous: number;
    change: number | null;
  };
  series: { t: string; count: number }[];
  byCategory: { category: string; count: number; share: number; readRate: number | null }[];
  bySeverity: { severity: string; count: number }[];
  byOrganisation: { tenantId: string; name: string; count: number; share: number }[];
  bursts: { userId: string; name: string; role: string; hourStart: string; count: number }[];
  burstThreshold: number;
  fanOut: { category: string; notifications: number; events: number; avgRecipients: number }[];
  repeats: { groups: number; notifications: number; categories: string[] };
  channels: Record<
    "push" | "web_push" | "email",
    { sent: number; failed: number; suppressed: number }
  >;
  suppressed: { duplicate: number; burst: number };
  deliveryLogSince: string | null;
  insights: NotificationInsight[];
  guard: NotificationGuardSettings;
};
export type NotificationPerson = {
  userId: string;
  name: string;
  role: string;
  organisation: string;
  tenantId: string;
  total: number;
  perDay: number;
  perActiveDay: number;
  peakPerHour: number;
  unreadRate: number;
  topCategory: string | null;
  pushOff: boolean;
};
export type NotificationRole = {
  role: string;
  people: number;
  total: number;
  share: number;
  perPersonPerDay: number;
  p95PerPerson: number;
  maxPerPerson: number;
  unreadRate: number;
  peakPerHour: number;
};
export type NotificationTemplate = {
  category: string;
  title: string;
  example: string;
  message: string;
  count: number;
  recipients: number;
  organisations: number;
  share: number;
  readRate: number | null;
  previous: number;
  change: number | null;
};
export type NotificationPersonDetail = {
  userId: string;
  name: string;
  role: string;
  organisation: string;
  days: number;
  total: number;
  perDay: number;
  byCategory: { category: string; count: number; readRate: number | null }[];
  byHourOfDay: number[];
  recent: {
    id: string;
    category: string;
    severity: string;
    title: string;
    read: boolean;
    createdAt: string;
  }[];
};
export type NotificationStatsQuery = { days: number; tenantId?: string };
const notificationQuery = (
  q: NotificationStatsQuery,
  extra: Record<string, string | number | undefined> = {},
) => {
  const params = new URLSearchParams({ days: String(q.days) });
  if (q.tenantId) params.set("tenantId", q.tenantId);
  for (const [key, value] of Object.entries(extra))
    if (value !== undefined && value !== "") params.set(key, String(value));
  return params.toString();
};
export const getPlatformNotificationOverview = (t: string, q: NotificationStatsQuery) =>
  request<NotificationOverview>(`/platform/notifications/overview?${notificationQuery(q)}`, {}, t);
export const listPlatformNotificationPeople = (
  t: string,
  q: NotificationStatsQuery & {
    sort: "total" | "peak" | "unread" | "daily";
    q?: string;
    role?: string;
    offset?: number;
  },
) =>
  request<{ days: number; count: number; people: NotificationPerson[] }>(
    `/platform/notifications/people?${notificationQuery(q, { sort: q.sort, q: q.q, role: q.role, offset: q.offset })}`,
    {},
    t,
  );
export const getPlatformNotificationPerson = (t: string, userId: string, days: number) =>
  request<NotificationPersonDetail>(
    `/platform/notifications/people/${encodeURIComponent(userId)}?days=${days}`,
    {},
    t,
  );
export const listPlatformNotificationRoles = (t: string, q: NotificationStatsQuery) =>
  request<{ days: number; roles: NotificationRole[] }>(
    `/platform/notifications/roles?${notificationQuery(q)}`,
    {},
    t,
  );
export const listPlatformNotificationTemplates = (t: string, q: NotificationStatsQuery) =>
  request<{ days: number; templates: NotificationTemplate[] }>(
    `/platform/notifications/templates?${notificationQuery(q)}`,
    {},
    t,
  );
export const getPlatformNotificationHeatmap = (t: string, q: NotificationStatsQuery) =>
  request<{ days: number; grid: number[][] }>(
    `/platform/notifications/heatmap?${notificationQuery(q)}`,
    {},
    t,
  );
export type NotificationLogItem = {
  id: string;
  kind: "notification" | "delivery";
  createdAt: string;
  tenantId: string | null;
  organisation: string;
  recipientId: string | null;
  recipient: string;
  role: string;
  category: string;
  severity: string;
  title: string;
  message: string;
  channel: "in_app" | "push" | "web_push" | "email";
  status: "sent" | "failed" | "suppressed";
  reason: string | null;
  read: boolean | null;
};
export const listPlatformNotificationLog = (
  t: string,
  q: NotificationStatsQuery & {
    q?: string;
    channel?: string;
    status?: string;
    category?: string;
    offset?: number;
  },
) =>
  request<{ days: number; total: number; items: NotificationLogItem[] }>(
    `/platform/notifications/log?${notificationQuery(q, { q: q.q, channel: q.channel, status: q.status, category: q.category, offset: q.offset })}`,
    {},
    t,
  );
export const getPlatformNotificationGuard = (t: string) =>
  request<NotificationGuardSettings>("/platform/notifications/guard", {}, t);
export const savePlatformNotificationGuard = (
  t: string,
  values: Partial<
    Pick<NotificationGuardSettings, "enabled" | "dedupeWindowMinutes" | "pushPerRecipientPerHour">
  >,
) =>
  request<NotificationGuardSettings>(
    "/platform/notifications/guard",
    { method: "PUT", body: JSON.stringify(values) },
    t,
  );

// ---- Platform console ----
//
// Mirrors app.api.v1.platform on the backend, which is gated by
// get_platform_owner: the system_admin role AND membership of the
// platform tenant. Only Šoma360's own operator staff can call any of
// these; a customer's org_admin gets a 403 whatever their plan.
//
// These screens read from here and NEVER from store bootstrap state.
// Bootstrap is tenant-scoped, and a platform admin's own tenant has no
// customer sites, tasks or users - so anything sourced from the store
// would render convincingly empty rather than wrong-and-obvious.

export interface PlatformOrganisation {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string | null;
  userCount: number;
  subscription: {
    tier: string;
    tierLabel: string | null;
    status: string;
    seats: number | null;
    currentPeriodEnd: string | null;
    trialEndsAt: string | null;
    billingEmail: string | null;
    modules: string[];
    /** What the organisation is right now, from the stored status and the period dates. */
    effectiveStatus?: string;
    /** No end date: never expires on its own. */
    openEnded?: boolean;
    statusReason?: string | null;
  } | null;
}

export interface PlatformSummary {
  totalOrganisations: number;
  totalActiveUsers: number;
  byTier: Record<string, number>;
  byStatus: Record<string, number>;
  signupsLast30Days: Record<string, number>;
  recentActivity: {
    id: string;
    tenantId: string;
    tenantName: string;
    action: string;
    actorEmail: string | null;
    occurredAt: string;
  }[];
}

/** One onboarding grant, as the operator's console sees it.
 *
 * Deliberately carries no claimId/claimSecret - those belong to the
 * scanning device alone. `matchWord` is the point of the approval
 * screen: the operator reads it against what the customer says. */
export interface OnboardingGrant {
  id: string;
  tenantId: string;
  organisationName: string | null;
  adminUserId: string;
  status: "pending" | "scanned" | "approved" | "rejected" | "revoked";
  attempt: number;
  matchWord: string | null;
  deviceLabel: string | null;
  scanIp: string | null;
  scannedAt: string | null;
  activatesAt: string | null;
  expiresAt: string | null;
  rejectedReason: string | null;
  collectedAt: string | null;
  isLive: boolean;
  /** Only present while the grant is still claimable - a spent code
   * cannot be re-rendered from a stale screen. */
  signedValue: string | null;
  createdAt: string | null;
}

export function getPlatformSummary(accessToken: string) {
  return request<PlatformSummary>(
    "/platform/organisations/summary",
    {},
    accessToken,
  );
}

export function listPlatformOrganisations(
  accessToken: string,
  page = 1,
  pageSize = 25,
) {
  return request<{ items: PlatformOrganisation[]; total: number }>(
    `/platform/organisations?page=${page}&pageSize=${pageSize}`,
    {},
    accessToken,
  );
}

/**
 * A short-lived token that acts inside one organisation as its administrator, for a platform operator. The web
 * console's "Enter" uses the same endpoint. Every action taken with it is recorded in that organisation's audit trail
 * under the operator's own name (see _resolve_impersonated_user on the backend). It has no refresh token; trade a
 * still-valid one for a fresh one with refreshImpersonation.
 */
export async function impersonateOrganisation(
  accessToken: string,
  tenantId: string,
) {
  const result = await request<{
    accessToken: string;
    expiresIn: number;
    tenantId: string;
    tenantName: string;
  }>(
    `/platform/organisations/${tenantId}/impersonate`,
    { method: "POST" },
    accessToken,
  );
  impersonationTokens.add(result.accessToken);
  return result;
}

export async function refreshImpersonation(impersonationToken: string) {
  const result = await request<{ accessToken: string; expiresIn: number }>(
    "/auth/impersonation/refresh",
    { method: "POST" },
    impersonationToken,
  );
  impersonationTokens.add(result.accessToken);
  return result;
}

export function getPlatformOrganisation(accessToken: string, tenantId: string) {
  return request<PlatformOrganisation>(
    `/platform/organisations/${tenantId}`,
    {},
    accessToken,
  );
}

export interface PlatformSite {
  id: string;
  name: string;
  address: string;
  active: boolean;
  tenantId: string;
  tenantName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number | null;
}

/** Every customer site with real coordinates, across every organisation
 * - a site with no geofence configured is silently excluded server-side
 * (see PlatformController.list_all_sites), same as the web console's
 * Sites map. No pagination - the organisation detail screen's own Sites
 * section filters this down to one tenantId client-side, same pattern
 * as web's PlatformSitesTab. */
export function listPlatformSites(accessToken: string) {
  return request<PlatformSite[]>(
    "/platform/organisations/sites",
    {},
    accessToken,
  );
}

export function setPlatformOrganisationState(
  accessToken: string,
  tenantId: string,
  action: "suspend" | "reactivate" | "cancel",
  /** Required for suspend and cancel: kept in the audit trail and shown to the organisation's admins. */
  reason?: string,
) {
  return request<PlatformOrganisation>(
    `/platform/organisations/${tenantId}/${action}`,
    { method: "POST", body: JSON.stringify({ reason: reason?.trim() || null }) },
    accessToken,
  );
}

/** Download an organisation's archive (.zip) to the app's cache and return its file uri. */
export async function downloadOrganisationArchive(
  accessToken: string,
  tenantId: string,
  filename: string,
): Promise<string> {
  const FileSystem = await import("expo-file-system/legacy");
  const target = `${FileSystem.cacheDirectory}${filename}`;
  const token = await ensureFreshAccessToken(accessToken);
  const result = await FileSystem.downloadAsync(
    `${API_BASE_URL}/platform/organisations/${tenantId}/export`,
    target,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(target, { idempotent: true });
    throw new Error(result.status === 401 ? "Your session expired. Sign in again." : "Could not export the organisation.");
  }
  return result.uri;
}

export interface ImportedOrganisation {
  tenantId: string;
  name: string;
  slug: string;
  rowCounts: Record<string, number>;
  files: number;
}

/** Rebuild an organisation from an archive made by Export on another server. It arrives suspended. */
export async function importPlatformOrganisation(
  accessToken: string,
  uri: string,
  filename: string,
  slug?: string,
): Promise<ImportedOrganisation> {
  const send = (token: string) => {
    const form = new FormData();
    form.append("file", { uri, name: filename, type: "application/zip" } as unknown as Blob);
    if (slug?.trim()) form.append("slug", slug.trim());
    return fetch(`${API_BASE_URL}/platform/organisations/import`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  };
  let response = await send(await ensureFreshAccessToken(accessToken));
  if (response.status === 401) {
    const renewed = await refreshAccessToken();
    if (renewed) response = await send(renewed);
  }
  if (!response.ok) {
    await throwForStatus(response);
  }
  return (await response.json()) as ImportedOrganisation;
}

/** Delete an organisation for good, as far as anyone can tell. `confirmName` must be the organisation's name. */
export function deletePlatformOrganisation(
  accessToken: string,
  tenantId: string,
  confirmName: string,
  reason?: string,
) {
  return request<{ id: string; deleted: boolean }>(
    `/platform/organisations/${tenantId}/delete`,
    { method: "POST", body: JSON.stringify({ confirmName, reason: reason?.trim() || null }) },
    accessToken,
  );
}

export function updatePlatformSubscription(
  accessToken: string,
  tenantId: string,
  payload: { tier?: string; seats?: number | null },
) {
  return request<PlatformOrganisation>(
    `/platform/organisations/${tenantId}/subscription`,
    { method: "PATCH", body: JSON.stringify(payload) },
    accessToken,
  );
}

/** Create an organisation. deliveryMethod "qr" suppresses the invite
 * email and mints an onboarding grant instead - the two are mutually
 * exclusive server-side, since two live ways into one account means the
 * unwatched one is the liability. */
export function provisionOrganisation(
  accessToken: string,
  payload: {
    organisationName: string;
    adminDisplayName: string;
    adminEmail: string;
    tier: string;
    seats?: number | null;
    /** When the first billing period ends; null or absent means open-ended (never expires). */
    periodEnd?: string | null;
    deliveryMethod?: "email" | "qr";
  },
) {
  return request<
    PlatformOrganisation & {
      adminUserId: string;
      adminEmail: string;
      deliveryMethod: string;
    }
  >(
    "/platform/organisations",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

// ---- QR onboarding, operator side ----

export function getOnboardingStatus(accessToken: string, tenantId: string) {
  return request<{ grant: OnboardingGrant | null }>(
    `/platform/organisations/${tenantId}/onboarding`,
    {},
    accessToken,
  );
}

/** Opens the 15-minute live window. This - not provisioning - is when
 * the code becomes scannable, which is what makes a screenshot taken
 * earlier useless. */
export function revealOnboardingCode(accessToken: string, tenantId: string) {
  return request<OnboardingGrant>(
    `/platform/organisations/${tenantId}/onboarding/reveal`,
    { method: "POST" },
    accessToken,
  );
}

export function reopenOnboardingCode(accessToken: string, tenantId: string) {
  return request<OnboardingGrant>(
    `/platform/organisations/${tenantId}/onboarding/reopen`,
    { method: "POST" },
    accessToken,
  );
}

export function revokeOnboardingCode(accessToken: string, tenantId: string) {
  return request<OnboardingGrant>(
    `/platform/organisations/${tenantId}/onboarding/revoke`,
    { method: "POST" },
    accessToken,
  );
}

export function listPendingOnboarding(accessToken: string) {
  return request<OnboardingGrant[]>(
    "/platform/onboarding/pending",
    {},
    accessToken,
  );
}

export function approveOnboarding(accessToken: string, grantId: string) {
  return request<OnboardingGrant>(
    `/platform/onboarding/${grantId}/approve`,
    { method: "POST" },
    accessToken,
  );
}

export function rejectOnboarding(
  accessToken: string,
  grantId: string,
  reason?: string,
) {
  return request<OnboardingGrant>(
    `/platform/onboarding/${grantId}/reject`,
    { method: "POST", body: JSON.stringify({ reason: reason ?? null }) },
    accessToken,
  );
}

/** The QR image URL. Authenticated, unlike /codes/render/qr.svg - this
 * code is a claim on an account that doesn't exist yet, so it's served
 * only to the operator who owns it. Fetched rather than used as an
 * <Image src>, since RN can't attach an Authorization header to one. */
export async function fetchOnboardingQrSvg(
  accessToken: string,
  tenantId: string,
): Promise<string> {
  const response = await fetch(
    `${API_BASE_URL}/platform/organisations/${tenantId}/onboarding/qr.svg`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!response.ok) {
    await throwForStatus(response);
  }
  return response.text();
}

// ---- QR onboarding, customer side ----
//
// Unauthenticated by necessity: the device calling these has no account
// yet. None returns a credential except collectOnboarding, and only
// after a platform admin approved the scan AND this device proves it
// holds the claim secret it generated locally.

export function scanOnboardingCode(value: string, deviceLabel?: string) {
  return request<{
    claimId: string;
    claimSecret: string;
    matchWord: string;
    organisationName: string | null;
    status: string;
    expiresAt: string | null;
  }>("/auth/onboarding/scan", {
    method: "POST",
    body: JSON.stringify({ value, deviceLabel: deviceLabel ?? null }),
  });
}

export function pollOnboarding(claimId: string, claimSecret: string) {
  return request<{
    status: string;
    organisationName: string | null;
    matchWord: string | null;
    rejectedReason: string | null;
    ready: boolean;
    expiresAt: string | null;
  }>("/auth/onboarding/poll", {
    method: "POST",
    body: JSON.stringify({ claimId, claimSecret }),
  });
}

export async function collectOnboarding(claimId: string, claimSecret: string) {
  const auth = await request<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    user: Record<string, unknown>;
    mustChangePassword: boolean;
    hasSeenWelcome?: boolean;
  }>("/auth/onboarding/collect", {
    method: "POST",
    body: JSON.stringify({ claimId, claimSecret }),
  });
  const session: BackendSession = {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    expiresAt: new Date(Date.now() + auth.expiresIn * 1000).toISOString(),
  };
  const bootstrap = await loadBackendBootstrap(session.accessToken);
  return {
    session,
    bootstrap,
    mustChangePassword: auth.mustChangePassword,
    hasSeenWelcome: auth.hasSeenWelcome ?? false,
  };
}

/** Sets the first password for an account flagged mustChangePassword.
 * Takes no current password - see AuthController.set_initial_password
 * for why /auth/change-password cannot serve these accounts. */
export function setInitialPassword(accessToken: string, password: string) {
  return request<{ success: boolean }>(
    "/auth/set-initial-password",
    { method: "POST", body: JSON.stringify({ password }) },
    accessToken,
  );
}

/** Discharges the one-time post-onboarding welcome screen so it never
 * shows again for this account, on any device. */
export function markWelcomeSeen(accessToken: string) {
  return request<{ success: boolean }>(
    "/auth/welcome-seen",
    { method: "POST", body: JSON.stringify({}) },
    accessToken,
  );
}

// ---- QR staff onboarding ----
//
// Mirrors app.api.v1.users' /staff-onboarding routes (manager side) and
// app.api.v1.auth's (the new starter's side). The same handshake the
// platform console uses for whole organisations, issued here by an
// organisation's own managers for people they may already add via
// POST /users - see StaffOnboardingController's docstring for why this
// is a delivery channel rather than a new power.

/** One staff grant, as a manager's screen sees it. No claim pair: that
 * belongs to the scanning device alone. */
export interface StaffGrant {
  id: string;
  staffUserId: string;
  staffName: string | null;
  staffEmail: string | null;
  role: string | null;
  siteName: string | null;
  status: "pending" | "scanned" | "approved" | "rejected" | "revoked";
  attempt: number;
  matchWord: string | null;
  deviceLabel: string | null;
  scanIp: string | null;
  scannedAt: string | null;
  expiresAt: string | null;
  rejectedReason: string | null;
  collectedAt: string | null;
  isLive: boolean;
  signedValue: string | null;
  createdAt: string | null;
}

export function createStaffOnboarding(
  accessToken: string,
  payload: {
    displayName: string;
    email: string;
    role: string;
    siteId?: string | null;
  },
) {
  return request<StaffGrant>(
    "/users/staff-onboarding",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

export function listPendingStaffOnboarding(accessToken: string) {
  return request<StaffGrant[]>(
    "/users/staff-onboarding/pending",
    {},
    accessToken,
  );
}

export function approveStaffOnboarding(accessToken: string, grantId: string) {
  return request<StaffGrant>(
    `/users/staff-onboarding/${grantId}/approve`,
    { method: "POST" },
    accessToken,
  );
}

export function rejectStaffOnboarding(
  accessToken: string,
  grantId: string,
  reason?: string,
) {
  return request<StaffGrant>(
    `/users/staff-onboarding/${grantId}/reject`,
    { method: "POST", body: JSON.stringify({ reason: reason ?? null }) },
    accessToken,
  );
}

export function getStaffOnboardingStatus(
  accessToken: string,
  staffUserId: string,
) {
  return request<{ grant: StaffGrant | null }>(
    `/users/${staffUserId}/staff-onboarding`,
    {},
    accessToken,
  );
}

/** Opens the 15-minute live window. A POST, not a side effect of
 * fetching the image: the QR endpoint is a GET that may be refetched at
 * any time, and revealing on each fetch would mean the window never
 * actually expired. */
export function revealStaffOnboardingCode(
  accessToken: string,
  staffUserId: string,
) {
  return request<StaffGrant>(
    `/users/${staffUserId}/staff-onboarding/reveal`,
    { method: "POST" },
    accessToken,
  );
}

export function reopenStaffOnboardingCode(
  accessToken: string,
  staffUserId: string,
) {
  return request<StaffGrant>(
    `/users/${staffUserId}/staff-onboarding/reopen`,
    { method: "POST" },
    accessToken,
  );
}

/** The QR image. Authenticated, so fetched rather than used as an
 * <Image src> - RN cannot attach an Authorization header to one. */
export async function fetchStaffOnboardingQrSvg(
  accessToken: string,
  staffUserId: string,
): Promise<string> {
  const response = await fetch(
    `${API_BASE_URL}/users/${staffUserId}/staff-onboarding/qr.svg`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!response.ok) {
    await throwForStatus(response);
  }
  return response.text();
}

// ---- Clients (people with a client account) ----

export interface ClientRow {
  id: string;
  displayName: string;
  username: string;
  email: string;
  phone: string | null;
  status: string;
  marketingOptIn: boolean;
  emailVerified: boolean;
  visits: number;
  lastVisitAt: string | null;
  createdAt: string;
}

function clientsQuery(opts: { q?: string; marketingOnly?: boolean; limit?: number; offset?: number }): string {
  const qs = new URLSearchParams();
  if (opts.q) qs.set("q", opts.q);
  if (opts.marketingOnly) qs.set("marketingOnly", "true");
  if (opts.limit) qs.set("limit", String(opts.limit));
  if (opts.offset) qs.set("offset", String(opts.offset));
  const tail = qs.toString();
  return tail ? `?${tail}` : "";
}

export function listClients(
  accessToken: string,
  opts: { q?: string; marketingOnly?: boolean; limit?: number; offset?: number } = {},
) {
  return request<{ total: number; marketingTotal: number; clients: ClientRow[] }>(
    `/clients${clientsQuery(opts)}`,
    {},
    accessToken,
  );
}

/** The Clients figures (GET /clients/stats). Money is in minor units (cents). */
export interface ClientStats {
  currency: string;
  growth: {
    total: number;
    newThisWeek: number;
    newThisMonth: number;
    neverVisited: number;
    returning: number;
    active: number;
    lapsed: number;
    lapsedAfterDays: number;
  };
  engagement: { visits: number; averageVisits: number; gamesEntered: number; playingClients: number };
  marketing: { optedIn: number; optInRate: number; emailVerified: number; emailVerifiedRate: number; blocked: number };
  spend: { totalMinor: number; spendingClients: number; averagePerClientMinor: number; averagePerVisitMinor: number };
  bySite: { siteId: string; siteName: string; visits: number }[];
}

export const getClientStats = (accessToken: string) => request<ClientStats>("/clients/stats", {}, accessToken);

/** The client list as CSV text, to hand to the system share sheet. */
export async function fetchClientsCsv(
  accessToken: string,
  opts: { q?: string; marketingOnly?: boolean } = {},
): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/clients/export.csv${clientsQuery(opts)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    await throwForStatus(response);
  }
  return response.text();
}

// ---- QR staff onboarding, the new starter's side ----
//
// Unauthenticated: the person calling these has an account that is not
// usable yet. Nothing returns a credential except collect, and only
// after a manager approved the scan AND this device proves it holds the
// claim secret it generated locally.

export function scanStaffOnboardingCode(value: string, deviceLabel?: string) {
  return request<{
    claimId: string;
    claimSecret: string;
    matchWord: string;
    organisationName: string | null;
    staffFirstName: string | null;
    status: string;
    expiresAt: string | null;
  }>("/auth/staff-onboarding/scan", {
    method: "POST",
    body: JSON.stringify({ value, deviceLabel: deviceLabel ?? null }),
  });
}

export function pollStaffOnboarding(claimId: string, claimSecret: string) {
  return request<{
    status: string;
    organisationName: string | null;
    matchWord: string | null;
    rejectedReason: string | null;
    ready: boolean;
    expiresAt: string | null;
  }>("/auth/staff-onboarding/poll", {
    method: "POST",
    body: JSON.stringify({ claimId, claimSecret }),
  });
}

export async function collectStaffOnboarding(
  claimId: string,
  claimSecret: string,
) {
  const auth = await request<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    user: Record<string, unknown>;
    mustChangePassword: boolean;
    hasSeenWelcome?: boolean;
  }>("/auth/staff-onboarding/collect", {
    method: "POST",
    body: JSON.stringify({ claimId, claimSecret }),
  });
  const session: BackendSession = {
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    expiresAt: new Date(Date.now() + auth.expiresIn * 1000).toISOString(),
  };
  const bootstrap = await loadBackendBootstrap(session.accessToken);
  return {
    session,
    bootstrap,
    mustChangePassword: auth.mustChangePassword,
    hasSeenWelcome: auth.hasSeenWelcome ?? false,
  };
}

// ---- Inspections ----

/** Approve (score >= 80) or send a task back (with a reason, which also
 * creates a corrective action). Same endpoint the web inspector uses. */
export function decideInspection(
  accessToken: string,
  inspectionId: string,
  payload: {
    decision: "approve" | "reject";
    score: number;
    scores?: Record<string, number>;
    comments?: string;
    reason?: string;
  },
) {
  return request<Record<string, unknown>>(
    `/inspections/${inspectionId}/decision`,
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

// ---- Visitor wayfinding (staff installing beacons) ----

export interface WayfindingBeaconRecord {
  id: string;
  code: string;
  name: string;
  kind: string;
  latitude: number;
  longitude: number;
  safePoint: boolean;
  active: boolean;
  edgeCount: number;
}

export function listWayfindingBeacons(accessToken: string, siteId: string) {
  return request<WayfindingBeaconRecord[]>(
    `/wayfinding/beacons?siteId=${encodeURIComponent(siteId)}`,
    {},
    accessToken,
  );
}

/** Installs a beacon at the phone's current position; the server links it
 * to the nearest existing beacons automatically. */
export function installWayfindingBeacon(
  accessToken: string,
  payload: {
    siteId: string;
    name: string;
    kind: string;
    latitude: number;
    longitude: number;
    accuracyM: number | null;
    safePoint: boolean;
  },
) {
  return request<WayfindingBeaconRecord>(
    "/wayfinding/beacons",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

/** A staff walk between two beacons: trusted on its own, marks the path
 * verified and completes any open "walk this path" task. `blocked` closes it. */
export function recordWayfindingPatrol(
  accessToken: string,
  payload: {
    aBeaconId: string;
    bBeaconId: string;
    seconds?: number;
    blocked?: boolean;
    note?: string;
    /** The GPS track as walked, [[lat, lng], ...]; the server keeps it (simplified) as the path's shape. */
    trail?: number[][];
  },
) {
  return request<{
    tasksCompleted: number;
    walkSeconds: number;
    shapeSource?: string | null;
  }>(
    "/wayfinding/patrol",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

/** Marks many notifications read in one request (the server takes a list of ids). */
export function markNotificationsRead(accessToken: string, ids: string[]) {
  return request<{ updated: number }>(
    "/notifications/read",
    { method: "PATCH", body: JSON.stringify({ ids }) },
    accessToken,
  );
}

/** The optional note the person doing a task leaves for the reviewer. An empty note clears it. */
export function saveTaskNote(
  accessToken: string,
  taskId: string,
  note: string,
  replay?: { actionAt: string; offlineRecorded: boolean },
) {
  return request<Task>(
    `/tasks/${taskId}/note`,
    { method: "PUT", body: JSON.stringify({ note, ...replay }) },
    accessToken,
  );
}

export interface WayfindingEdgeRecord {
  id: string;
  aBeaconId: string;
  bBeaconId: string;
  status: "open" | "closed" | "hazard";
  source: "geometry" | "observed" | "manual";
  confidence: number;
  verifiedAt: string | null;
  /** The points between the two signs, from a to b; empty means a straight line (a guess). */
  polyline?: number[][];
  shapeSource?: "walked" | "drawn" | null;
}

/** The walkable links between a site's signs (for drawing the map). */
export function listWayfindingEdges(accessToken: string, siteId: string) {
  return request<WayfindingEdgeRecord[]>(
    `/wayfinding/edges?siteId=${encodeURIComponent(siteId)}`,
    {},
    accessToken,
  );
}

// ---- Feedback ----

export interface FeedbackPayload {
  category: "bug" | "idea" | "question" | "other";
  message: string;
  /** Paths from uploadImage, at most five. */
  filePaths: string[];
  appVersion?: string;
  platform?: string;
}

/** Sends it to the Šoma360 team: kept in their inbox, and emailed too when the server has mail set up. */
export function sendFeedback(accessToken: string, payload: FeedbackPayload) {
  return request<{
    sent: boolean;
    photosAttached: number;
    photosSkipped: number;
  }>(
    "/feedback",
    { method: "POST", body: JSON.stringify(payload) },
    accessToken,
  );
}

// ---- Stock ----
// The server decides who may do what (role, and the organisation's stock
// policy); these only carry the request.

const stockRequest = <T>(
  accessToken: string,
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
) =>
  request<T>(
    `/stock${path}`,
    { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    accessToken,
  );

export const getStockAccess = (accessToken: string) =>
  stockRequest<StockAccess>(accessToken, "/access");

// What the caller may change in the built-in menu (who may is chosen by owners on the web app).
export const getMenuAccess = (accessToken: string) =>
  request<MenuAccess>("/table-service/menu/access", {}, accessToken);

export const listStockLocations = (accessToken: string, siteId: string) =>
  stockRequest<StockLocation[]>(
    accessToken,
    `/locations?siteId=${encodeURIComponent(siteId)}`,
  );

export const listStockLevels = (accessToken: string, siteId: string) =>
  stockRequest<StockLevel[]>(
    accessToken,
    `/levels?siteId=${encodeURIComponent(siteId)}`,
  );

export const listStockRestockTasks = (accessToken: string, siteId: string) =>
  stockRequest<StockRestockTask[]>(
    accessToken,
    `/restock-tasks?siteId=${encodeURIComponent(siteId)}`,
  );

export const listStockTransfersInTransit = (
  accessToken: string,
  siteId: string,
) =>
  stockRequest<StockTransfer[]>(
    accessToken,
    `/transfers?status=in_transit&siteId=${encodeURIComponent(siteId)}`,
  );

/** A site's stock at a glance. siteId "all" is every site together: organisation admins and operations managers only. */
export const getStockOverview = (
  accessToken: string,
  siteId: string,
  days = 30,
) =>
  stockRequest<StockOverview>(
    accessToken,
    `/overview?siteId=${encodeURIComponent(siteId)}&days=${days}`,
  );

/** Stock lent to other sites and not yet back, and stock this site has borrowed. */
export const listStockLoans = (accessToken: string, siteId: string) =>
  stockRequest<{ toBeReturned: StockLoan[]; weOwe: StockLoan[] }>(
    accessToken,
    `/loans?siteId=${encodeURIComponent(siteId)}`,
  );

/** The borrower sends (part of) a loan back; the lender confirms it on arrival like any transfer. */
export const returnStockLoan = (
  accessToken: string,
  loanId: string,
  qty: number,
) =>
  stockRequest<StockTransfer>(
    accessToken,
    `/loans/${encodeURIComponent(loanId)}/return`,
    { qty },
  );

export const issueStock = (
  accessToken: string,
  payload: {
    itemId: string;
    locationId: string;
    qty: number;
    referenceType: "task" | "round" | "location";
    referenceId: string;
    /** Set on a queued request: a replay returns the first result instead of booking twice. */
    clientRef?: string;
    /** When it really happened (a request queued offline). */
    occurredAt?: string;
  },
) => stockRequest<StockMovement>(accessToken, "/issue", payload);

export const logStockWaste = (
  accessToken: string,
  payload: {
    itemId: string;
    locationId: string;
    qty: number;
    reasonCode: string;
    clientRef?: string;
    occurredAt?: string;
  },
) => stockRequest<StockMovement>(accessToken, "/waste", payload);

export const receiveStockDelivery = (
  accessToken: string,
  payload: {
    locationId: string;
    supplierId?: string;
    supplier?: string;
    deliveryRef?: string;
    /** unit: "base", "pack", or the name of one of the item's units. */
    lines: {
      itemId: string;
      qty: number;
      unit: string;
      ordered?: number;
      quality?: StockQualityIssue;
      /** The wrong product, refused: nothing is booked in. */
      rejected?: boolean;
      /** From a scanned invoice, remembered so the next one matches by itself. */
      supplierCode?: string;
      invoiceDescription?: string;
      packSize?: number;
    }[];
    /** Uploaded invoice pages / photos. */
    files?: string[];
  },
) => stockRequest<StockMovement[]>(accessToken, "/receive", payload);

/** Reads an invoice photo into a draft delivery (done on the server, in a few seconds). Nothing is booked. */
export async function scanStockInvoice(
  accessToken: string,
  siteId: string,
  uri: string,
  filename: string,
  mimeType = "image/jpeg",
): Promise<InvoiceDraft> {
  const send = (token: string) => {
    const form = new FormData();
    form.append("siteId", siteId);
    form.append("file", {
      uri,
      name: filename,
      type: mimeType,
    } as unknown as Blob);
    return fetch(`${API_BASE_URL}/stock/invoices/scan`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  };
  let response = await send(freshestAccessToken(accessToken));
  if (response.status === 401) {
    const renewed = await refreshAccessToken();
    if (renewed) response = await send(renewed);
  }
  if (!response.ok) {
    await throwForStatus(response);
  }
  return (await response.json()) as InvoiceDraft;
}

/** Stock that is not a paid delivery: a shop returning or giving stock, a rebate, or from the owner.
 * Lands in the site's main store. */
export const receiveStockFromShop = (
  accessToken: string,
  payload: {
    siteId: string;
    source: "shop" | "rebate" | "owner";
    fromSiteId?: string;
    note?: string;
    lines: { itemId: string; qty: number; unit: string }[];
  },
) => stockRequest<StockMovement[]>(accessToken, "/receive-from-shop", payload);

export const listStockSuppliers = (accessToken: string) =>
  stockRequest<StockSupplier[]>(accessToken, "/suppliers");

export const receiveStockTransfer = (accessToken: string, id: string) =>
  stockRequest<StockTransfer>(accessToken, `/transfers/${id}/receive`, {});

export const completeStockRestockTask = (accessToken: string, id: string) =>
  stockRequest<StockRestockTask>(
    accessToken,
    `/restock-tasks/${id}/complete`,
    {},
  );

// Cycle counts: blind until submitted (the server withholds the expected figure).
export const startStockCount = (
  accessToken: string,
  siteId: string,
  options: { kind?: "handover" | "cycle"; shiftId?: string } = {},
) =>
  stockRequest<StockCountSession>(accessToken, "/counts", {
    siteId,
    ...options,
  });

export const assignStockCountLines = (
  accessToken: string,
  countId: string,
  assigneeId: string | null,
  lineIds: string[],
) =>
  stockRequest<StockCountSession>(accessToken, `/counts/${countId}/assign`, {
    assigneeId,
    lineIds,
  });

export const listStockCountHelpers = (
  accessToken: string,
  siteId: string,
  countId?: string,
) =>
  stockRequest<StockCountHelper[]>(
    accessToken,
    `/sites/${encodeURIComponent(siteId)}/counters${countId ? `?countId=${encodeURIComponent(countId)}` : ""}`,
  );

export const listStockShifts = (accessToken: string, siteId: string) =>
  stockRequest<StockShift[]>(
    accessToken,
    `/sites/${encodeURIComponent(siteId)}/shifts`,
  );

export const getStockHandoverReport = (
  accessToken: string,
  siteId: string,
  start?: string,
  end?: string,
) => {
  const params = new URLSearchParams({ siteId });
  if (start) params.set("start", start);
  if (end) params.set("end", end);
  return stockRequest<StockHandoverReport>(
    accessToken,
    `/report/handovers?${params}`,
  );
};

export const enterStockCount = (
  accessToken: string,
  countId: string,
  lineId: string,
  counted: number,
) =>
  stockRequest<StockCountSession>(
    accessToken,
    `/counts/${countId}/lines/${lineId}`,
    { counted },
    "PUT",
  );

export const submitStockCount = (accessToken: string, countId: string) =>
  stockRequest<StockCountSession>(accessToken, `/counts/${countId}/submit`, {});

export const giveStockCountReason = (
  accessToken: string,
  countId: string,
  lineId: string,
  reasonCode: string,
) =>
  stockRequest<StockCountSession>(
    accessToken,
    `/counts/${countId}/lines/${lineId}/reason`,
    { reasonCode },
  );

export const decideStockCountLine = (
  accessToken: string,
  countId: string,
  lineId: string,
  approve: boolean,
) =>
  stockRequest<StockCountSession>(
    accessToken,
    `/counts/${countId}/lines/${lineId}/decision`,
    { approve },
  );

export const listStockConversions = (accessToken: string, siteId: string) =>
  stockRequest<StockConversion[]>(
    accessToken,
    `/conversions?siteId=${encodeURIComponent(siteId)}`,
  );

// ---- Gamification ----

export type GamificationPeriod = "week" | "month";

export interface PointsBreakdownLine {
  label: string;
  count: number | null;
  points: number;
}

export interface GamificationBadge {
  key: string;
  label: string;
  description: string;
  earnedAt: string;
}

export type MyProgress =
  | { enabled: false }
  | {
      enabled: true;
      period: GamificationPeriod;
      siteId: string;
      siteName: string;
      rank: number | null;
      of: number;
      roleLabel: string;
      ways: { label: string; help: string; points: number; upTo: boolean }[];
      streak: number;
      longestStreak: number;
      badges: GamificationBadge[];
      points: number;
      tasks: number;
      onTime: number;
      punctualShifts: number;
      breakdown: PointsBreakdownLine[];
    };

/** The caller's own points, position, streak and badges. Self-service: the server only ever
 * returns the signed-in person's own numbers - never another person's name or points. */
export function getMyProgress(accessToken: string, period: GamificationPeriod) {
  return request<MyProgress>(
    `/gamification/me?period=${period}`,
    {},
    accessToken,
  );
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  role: string;
  roleLabel: string;
  /** Position among people in the same role. */
  rank: number | null;
  everyoneScore: number;
  everyoneRank: number | null;
  streak: number;
  points: number;
  breakdown: PointsBreakdownLine[];
}

export type Leaderboard =
  | { enabled: false; siteId: string; siteName: string }
  | {
      enabled: true;
      siteId: string;
      siteName: string;
      roles: { key: string; label: string }[];
      entries: LeaderboardEntry[];
    };

/** Supervisors and managers only: the named leaderboard for one site. */
export function getLeaderboard(accessToken: string, siteId: string, period: GamificationPeriod) {
  return request<Leaderboard>(
    `/gamification/leaderboard?siteId=${encodeURIComponent(siteId)}&period=${period}`,
    {},
    accessToken,
  );
}

// ---- Pay runs (organisation administrators and operations managers only) ----

export interface PayRuleRecord {
  id: string;
  name: string;
  description: string;
}

export interface PayAdjustment {
  label: string;
  amount: string;
}

export interface PayDay {
  manual?: boolean;
  label?: string;
  hoursEntered?: string | null;
  dayId: string;
  date: string | null;
  clockInAt: string | null;
  clockOutAt: string | null;
  workedMinutes: number | null;
  counted: boolean;
  reason: string | null;
  fraction: string;
  multiplier: string;
  baseHours: string;
  paidHours: string;
}

export interface PayPerson {
  /** False for someone deliberately left out of this run. */
  included?: boolean;
  userId: string;
  name: string;
  hasRate: boolean;
  rate: string;
  daysCounted: string;
  daysExcluded: number;
  unapprovedDays?: number;
  paidHours: string;
  earned: string;
  adjustments: PayAdjustment[];
  adjustmentTotal: string;
  gross: string;
  days: PayDay[];
}

export interface PayTotals {
  people: number;
  daysCounted: string;
  daysExcluded: number;
  paidHours: string;
  earned: string;
  adjustments: string;
  /** Everything payable: attendance pay plus flat lines. */
  gross: string;
  staffGross?: string;
  suppliers?: { lines: number; total: string; byPayee: Record<string, string> };
  flat?: { lines: number; gross: string; fines: string; net: string; byGroup: Record<string, string> };
}

export interface PayManualEntry {
  label: string;
  date: string | null;
  days: string;
  hours: string | null;
}

export interface PayHoliday {
  date: string;
  multiplier: string;
  label?: string;
}

export interface PayRunInput {
  title: string;
  siteIds: string[];
  start: string;
  end: string;
  ruleId: string | null;
  rule: Record<string, never> | null;
  holidays: PayHoliday[];
  rates: Record<string, string | null>;
  adjustments: Record<string, PayAdjustment[]>;
  manual: Record<string, PayManualEntry[]>;
  includeUserIds: string[];
  /** Left out on purpose, for a run covering one person or a chosen few. */
  excludeUserIds: string[];
  /** Flat fees and fines (needs the flat_lines pay feature). */
  flatLines: PayFlatLine[];
  /** Tips to share between staff (needs the tip_pools pay feature); null for none. */
  tipPool: PayTipPool | null;
  /** Payments to suppliers, drawn from what is owed (needs the payables pay feature). */
  supplierPayments: { payableId: string; amount: string }[];
  notes: string | null;
}

export interface PaySupplierLine {
  payableId: string;
  amount: string;
  payee?: string;
  description?: string;
  remaining?: string;
  popEmail?: string | null;
}

export interface Payable {
  id: string;
  payeeId: string;
  payee: string;
  payeeKind: string;
  popEmail: string | null;
  description: string;
  amount: string;
  amountPaid: string;
  remaining: string;
  status: "open" | "partial" | "paid";
  incurredOn: string | null;
  reference: string | null;
}

export interface PayTipPool {
  amount: string;
  mode: "days" | "equal";
  userIds: string[];
}

export interface PayFlatLine {
  id?: string;
  payee: string;
  group: string;
  description: string;
  amount: string;
  fine: string;
  net?: string;
}

export interface PayPreview {
  ruleName: string;
  ruleDescription: string;
  people: PayPerson[];
  totals: PayTotals;
  lastRates: Record<string, string>;
  candidates: { userId: string; name: string; role: string }[];
}

export interface PayRun {
  id: string;
  title: string;
  siteIds: string[];
  siteNames: string[];
  periodStart: string;
  periodEnd: string;
  ruleId: string | null;
  excludedUserIds: string[];
  ruleName: string;
  ruleDescription: string;
  holidays: PayHoliday[];
  flatLines?: PayFlatLine[];
  tipPool?: PayTipPool | null;
  supplierPayments?: PaySupplierLine[];
  currency: string;
  status: "draft" | "final" | "void";
  totals: PayTotals;
  notes: string | null;
  createdByName: string;
  finalisedByName: string | null;
  finalisedAt: string | null;
  voidReason: string | null;
  people?: PayPerson[];
}

export type PayFrequency = "weekly" | "biweekly" | "semimonthly" | "monthly" | "custom";
export type PayFeature = "staff_pay" | "pay_schedule" | "auto_create_runs" | "flat_lines" | "tip_pools" | "payables";
export interface PaySchedule {
  frequency: PayFrequency;
  /** 0 = Monday .. 6 = Sunday */
  weekStart: number;
  anchorDate: string | null;
  semimonthlyDays: [number, number];
  payLagDays: number;
  autoCreateLeadDays: number;
}
export interface PaySettings {
  features: Record<PayFeature, boolean>;
  schedule: PaySchedule;
}
export interface PayPeriod {
  start: string;
  end: string;
  label: string;
  payDate: string;
}
export interface PayPeriods {
  frequency: PayFrequency;
  current: PayPeriod | null;
  previous: PayPeriod | null;
  next: PayPeriod | null;
}
export const getPaySettings = (t: string) => request<PaySettings>("/payroll/settings", {}, t);
export const savePaySettings = (t: string, settings: PaySettings) =>
  request<PaySettings>("/payroll/settings", { method: "PUT", body: JSON.stringify(settings) }, t);
export const getPayPeriods = (t: string) => request<PayPeriods>("/payroll/schedule/periods", {}, t);

export const listPayables = (t: string, status?: "outstanding" | "open" | "partial" | "paid") =>
  request<{ items: Payable[]; outstanding: string }>(`/payroll/payables${status ? `?status=${status}` : ""}`, {}, t);
export const createPayable = (
  t: string,
  body: { payeeName: string; description: string; amount: string; reference?: string | null },
) => request<Payable>("/payroll/payables", { method: "POST", body: JSON.stringify(body) }, t);
export const deletePayable = (t: string, id: string) =>
  request<void>(`/payroll/payables/${id}`, { method: "DELETE" }, t);
export const listPayRules = (t: string) =>
  request<PayRuleRecord[]>("/payroll/rules", {}, t);
export const previewPayRun = (t: string, input: PayRunInput) =>
  request<PayPreview>(
    "/payroll/runs/preview",
    { method: "POST", body: JSON.stringify(input) },
    t,
  );
export const listPayRuns = (t: string) =>
  request<PayRun[]>("/payroll/runs", {}, t);
export const getPayRun = (t: string, id: string) =>
  request<PayRun>(`/payroll/runs/${id}`, {}, t);
export const createPayRun = (t: string, input: PayRunInput) =>
  request<PayRun>(
    "/payroll/runs",
    { method: "POST", body: JSON.stringify(input) },
    t,
  );
export const updatePayRun = (t: string, id: string, input: PayRunInput) =>
  request<PayRun>(
    `/payroll/runs/${id}`,
    { method: "PUT", body: JSON.stringify(input) },
    t,
  );
export const finalisePayRun = (t: string, id: string) =>
  request<PayRun>(`/payroll/runs/${id}/finalise`, { method: "POST" }, t);
export const voidPayRun = (t: string, id: string, reason: string) =>
  request<PayRun>(
    `/payroll/runs/${id}/void`,
    { method: "POST", body: JSON.stringify({ reason }) },
    t,
  );
export const deletePayRunDraft = (t: string, id: string) =>
  request<void>(`/payroll/runs/${id}`, { method: "DELETE" }, t);
export const logPayRunExport = (
  t: string,
  id: string,
  document: string,
  person?: string,
) =>
  request<void>(
    `/payroll/runs/${id}/exports`,
    {
      method: "POST",
      body: JSON.stringify({ document, person: person ?? null }),
    },
    t,
  );

// ---- Staff scheduling ----
export type BookingSite = {
  id: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
};
export type StaffBooking = {
  id: string;
  siteId: string;
  site: BookingSite;
  userId: string;
  userName: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  /** The shifts the booking covers (a double shift names both). Empty for custom hours or all day. */
  shiftIds: string[];
  shiftNames: string[];
  instructions: string;
  status: "booked" | "cancelled";
  notified: string[];
  bookedBy: string;
  tasks: { id: string; title: string; status: string }[];
  /** The person is not on this site's staff. The booking stands, but is flagged. */
  offSite?: boolean;
};
export type BookStaffInput = {
  siteId: string;
  userIds: string[];
  dates: string[];
  /** Shifts to book onto, or leave empty and give times. Times typed by hand win. */
  shiftIds?: string[];
  startTime: string | null;
  endTime: string | null;
  instructions: string;
};
export const listMyBookings = (t: string, start: string, end: string) =>
  request<StaffBooking[]>(`/schedule/mine?start=${start}&end=${end}`, {}, t);
export const listSiteBookings = (t: string, start: string, end: string, siteId?: string) =>
  request<StaffBooking[]>(
    `/schedule/bookings?start=${start}&end=${end}${siteId ? `&siteId=${encodeURIComponent(siteId)}` : ""}`,
    {},
    t,
  );
/** "mine" lists only the roles the signed-in manager looks after; "all" adds their extra roles. */
export const listBookablePeople = (
  t: string,
  siteId: string,
  scope: "mine" | "all" = "mine",
  /** With dates, each person lists the days in them they are on approved leave. */
  range?: { start: string; end: string },
) =>
  request<{ id: string; name: string; role: string; inPrimary?: boolean; onLeaveDates?: string[] }[]>(
    `/schedule/people?siteId=${encodeURIComponent(siteId)}&scope=${scope}${range ? `&start=${range.start}&end=${range.end}` : ""}`,
    {},
    t,
  );

/** People at a site who work together: booking one books the others. */
export const listStaffGroups = (t: string, siteId: string) =>
  request<StaffGroup[]>(`/schedule/groups?siteId=${encodeURIComponent(siteId)}`, {}, t);
export const createStaffGroup = (t: string, input: { siteId: string; name: string; userIds: string[] }) =>
  request<StaffGroup>("/schedule/groups", { method: "POST", body: JSON.stringify(input) }, t);
export const updateStaffGroup = (t: string, id: string, input: { name: string; userIds: string[] }) =>
  request<StaffGroup>(`/schedule/groups/${id}`, { method: "PUT", body: JSON.stringify(input) }, t);
export const deleteStaffGroup = (t: string, id: string) =>
  request<void>(`/schedule/groups/${id}`, { method: "DELETE" }, t);
/** Which staff roles a site manager or supervisor books at one site. mode "all" clears the limit. */
export const setRoleScope = (
  t: string,
  userId: string,
  siteId: string,
  scope: { mode: "all" | "roles"; roles: string[]; extraRoles: string[] },
) =>
  request<Record<string, unknown>>(
    `/users/${encodeURIComponent(userId)}/role-scope/${encodeURIComponent(siteId)}`,
    { method: "PUT", body: JSON.stringify(scope) },
    t,
  );
/** A whole roster week in one send: new bookings, changes and cancellations. Each person is told once, about
 * only the days that changed for them. Whatever could not be applied comes back in `skipped`. */
export type BookingBatchEntry = {
  action: "add" | "update" | "cancel";
  bookingId?: string;
  userId: string;
  date?: string;
  shiftIds: string[];
  startTime: string | null;
  endTime: string | null;
  instructions: string;
};
export const sendBookingBatch = (t: string, input: { siteId: string; entries: BookingBatchEntry[] }) =>
  request<{
    created: StaffBooking[];
    updated: StaffBooking[];
    cancelled: StaffBooking[];
    skipped: { userId: string; userName: string; date: string; reason?: string }[];
    /** People booked who are not on the site's staff: allowed, but flagged. */
    offSite?: { userId: string; userName: string }[];
    // Partners in a group are already in the draft, so the server must not add back one taken out.
  }>("/schedule/bookings/batch", { method: "POST", body: JSON.stringify({ ...input, withGroup: false }) }, t);
export const bookStaff = (t: string, input: BookStaffInput) =>
  request<{
    created: StaffBooking[];
    skipped: { userId: string; userName: string; date: string }[];
    offSite?: { userId: string; userName: string }[];
  }>("/schedule/bookings", { method: "POST", body: JSON.stringify(input) }, t);
/** The shifts set up for a site. They belong to Schedule: bookings name them, clock-in takes its
 * expected hours from them, and stock handover counts follow them. */
export const listSiteShifts = (t: string, siteId: string) =>
  request<StockShift[]>(
    `/schedule/shifts?siteId=${encodeURIComponent(siteId)}`,
    {},
    t,
  );
export const saveSiteShifts = (
  t: string,
  siteId: string,
  shifts: { id?: string; name: string; startTime: string; endTime: string }[],
) =>
  request<StockShift[]>(
    `/schedule/sites/${encodeURIComponent(siteId)}/shifts`,
    { method: "PUT", body: JSON.stringify({ shifts }) },
    t,
  );
/** The weekdays a site operates and the dates it is shut. Attendance alerts, bookings, recurring tasks and
 * hourly rounds follow it. */
export type Holiday = { id: string; date: string; name: string };
/** The organisation's public holiday calendar. It belongs to no module, so it is always reachable. */
export const listHolidays = (t: string, year: number) =>
  request<Holiday[]>(`/org-settings/holidays?year=${year}`, {}, t);
export const addHoliday = (t: string, date: string, name: string) =>
  request<Holiday>("/org-settings/holidays", { method: "POST", body: JSON.stringify({ date, name }) }, t);
export const removeHoliday = (t: string, id: string) =>
  request<{ ok: boolean }>(`/org-settings/holidays/${id}`, { method: "DELETE" }, t);
export const seedHolidays = (t: string, year: number) =>
  request<Holiday[]>(`/org-settings/holidays/seed-za?year=${year}`, { method: "POST" }, t);

export type OrgOperations = {
  workingHours: { start: string; end: string } | null;
  operatingDays: number[];
  closedOnPublicHolidays: boolean;
  closures: SiteClosure[];
};
/** The organisation's default working hours, operating days and company-wide closures. */
export const getOrgOperations = (t: string) => request<OrgOperations>("/org-settings/operations", {}, t);
export const saveOrgOperations = (t: string, body: OrgOperations & { cancelConflictingBookings?: boolean }) =>
  request<OrgOperations>("/org-settings/operations", { method: "PUT", body: JSON.stringify(body) }, t);
export const getOrgOperationsConflicts = (t: string, body: OrgOperations) =>
  request<{ total: number; days: { date: string; count: number }[] }>(
    "/org-settings/operations/conflicts",
    { method: "POST", body: JSON.stringify(body) },
    t,
  );
/** A site's own calendar. A null workingHours, operatingDays or closedOnPublicHolidays follows the organisation. */
export type SiteOperationsPayload = {
  workingHours: { start: string; end: string } | null;
  operatingDays: number[] | null;
  closedOnPublicHolidays: boolean | null;
  closures: SiteClosure[];
  openDates: string[];
  cancelConflictingBookings?: boolean;
};
export const saveSiteOperations = (t: string, siteId: string, body: SiteOperationsPayload) =>
  request<Site>(`/sites/${encodeURIComponent(siteId)}/operations`, { method: "PUT", body: JSON.stringify(body) }, t);
export const getSiteOperationsConflicts = (t: string, siteId: string, body: SiteOperationsPayload) =>
  request<{ total: number; days: { date: string; count: number }[] }>(
    `/sites/${encodeURIComponent(siteId)}/operations/conflicts`,
    { method: "POST", body: JSON.stringify(body) },
    t,
  );
export type ClosedDays = Record<string, Record<string, { kind: string; reason: string }>>;
/** The days each visible site is shut in a range (at most about three months), with the reason, public holidays included. */
export const getClosedDays = (t: string, start: string, end: string, siteId?: string) =>
  request<{ days: ClosedDays }>(
    `/sites/closed-days?start=${start}&end=${end}${siteId ? `&siteId=${encodeURIComponent(siteId)}` : ""}`,
    {},
    t,
  );
/** Upcoming bookings that would land on a closed day if this calendar were saved. Changes nothing. */
export const getOperatingCalendarConflicts = (
  t: string,
  siteId: string,
  body: { operatingDays: number[]; closedOnPublicHolidays: boolean; closures: SiteClosure[]; openDates: string[] },
) =>
  request<{ total: number; days: { date: string; count: number }[] }>(
    `/sites/${encodeURIComponent(siteId)}/operating-calendar/conflicts`,
    { method: "POST", body: JSON.stringify(body) },
    t,
  );
export const saveSiteOperatingCalendar = (
  t: string,
  siteId: string,
  body: { operatingDays: number[]; closedOnPublicHolidays: boolean; closures: SiteClosure[]; openDates: string[]; cancelConflictingBookings?: boolean },
) =>
  request<Site>(
    `/sites/${encodeURIComponent(siteId)}/operating-calendar`,
    { method: "PUT", body: JSON.stringify(body) },
    t,
  );
/** Change or cancel several people's bookings on several days in one go. Send only what to change. */
export const changeBookings = (
  t: string,
  input: {
    siteId: string;
    userIds: string[];
    dates: string[];
    action: "update" | "cancel";
    shiftIds?: string[];
    startTime?: string | null;
    endTime?: string | null;
    instructions?: string;
  },
) =>
  request<{
    changed: StaffBooking[];
    skipped: {
      userId: string;
      userName: string;
      date: string;
      reason: string;
    }[];
  }>(
    "/schedule/bookings/bulk",
    { method: "POST", body: JSON.stringify(input) },
    t,
  );
/** Change one booking: its hours or shifts and its instructions. The person is told. */
export const changeBooking = (
  t: string,
  id: string,
  patch: Partial<Pick<StaffBooking, "date" | "startTime" | "endTime" | "instructions" | "shiftIds">>,
) =>
  request<StaffBooking>(
    `/schedule/bookings/${id}`,
    { method: "PATCH", body: JSON.stringify(patch) },
    t,
  );

export const cancelBooking = (t: string, id: string) =>
  request<StaffBooking>(
    `/schedule/bookings/${id}/cancel`,
    { method: "POST" },
    t,
  );

// ---- Leave ----
export type LeaveStatus = "pending" | "approved" | "declined" | "cancelled";
export type LeaveType = {
  id: string;
  key: string;
  name: string;
  paid: boolean;
  /** Days a person gets each year. Null means no limit (unpaid leave). */
  daysPerYear: number | null;
  /** A medical note is needed when a request is longer than this many days. */
  noteAfterDays: number | null;
  active: boolean;
};
export type LeaveRequest = {
  id: string;
  siteId: string;
  userId: string;
  userName: string;
  typeId: string;
  typeName: string;
  paid: boolean;
  startDate: string;
  endDate: string;
  halfDay: "am" | "pm" | null;
  days: number;
  status: LeaveStatus;
  reason: string;
  noteUrl: string | null;
  decidedBy: string | null;
  decidedAt?: string | null;
  decisionNote: string | null;
  recordedByManager: boolean;
  /** Set on a decision: bookings taken off and open tasks to reassign. */
  cancelledBookings?: number;
  openTasks?: number;
};
export type LeaveBalance = {
  typeId: string;
  typeName: string;
  paid: boolean;
  allowance: number | null;
  adjusted: number;
  taken: number;
  pending: number;
  remaining: number | null;
};
export type LeaveBalances = {
  userId: string;
  userName: string;
  year: number;
  balances: LeaveBalance[];
};
export type LeaveRequestInput = {
  typeId: string;
  startDate: string;
  endDate: string;
  halfDay?: "am" | "pm" | null;
  reason?: string;
  noteUrl?: string | null;
};

export const listLeaveTypes = (t: string) =>
  request<LeaveType[]>("/leave/types", {}, t);
export const getLeaveBalances = (t: string) =>
  request<LeaveBalances>("/leave/balance", {}, t);
export const listLeaveRequests = (
  t: string,
  q: { status?: LeaveStatus; mine?: boolean; siteId?: string; start?: string; end?: string } = {},
) => {
  const params = new URLSearchParams();
  if (q.status) params.set("status", q.status);
  if (q.mine) params.set("mine", "true");
  if (q.siteId) params.set("siteId", q.siteId);
  if (q.start) params.set("start", q.start);
  if (q.end) params.set("end", q.end);
  return request<LeaveRequest[]>(`/leave/requests?${params}`, {}, t);
};
export const requestLeave = (t: string, input: LeaveRequestInput) =>
  request<LeaveRequest>(
    "/leave/requests",
    { method: "POST", body: JSON.stringify(input) },
    t,
  );
export const recordLeave = (
  t: string,
  input: LeaveRequestInput & { userId: string },
) =>
  request<LeaveRequest>(
    "/leave/requests/record",
    { method: "POST", body: JSON.stringify(input) },
    t,
  );
export const decideLeave = (
  t: string,
  id: string,
  approve: boolean,
  note?: string,
) =>
  request<LeaveRequest>(
    `/leave/requests/${id}/decision`,
    { method: "POST", body: JSON.stringify({ approve, note: note ?? null }) },
    t,
  );
export type OvertimeStatus =
  "awaiting_approval" | "approved" | "declined" | "expired" | "cancelled";
export interface OvertimeRequest {
  id: string;
  siteId: string;
  userId: string;
  userName: string;
  dayId: string;
  shiftEndAt: string;
  requestedAt: string;
  reason: string;
  status: OvertimeStatus;
  approverTier: "supervisor" | "site_manager" | "operations_manager";
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
}
/** pending: waiting for me to decide; history: decided at my sites; mine: my own requests. */
export const listOvertime = (
  t: string,
  scope: "pending" | "history" | "mine" = "pending",
  /** Narrow to one site and to requests made between two site-local days (for reports). */
  q: { siteId?: string; start?: string; end?: string } = {},
) => {
  const params = new URLSearchParams({ scope });
  if (q.siteId) params.set("siteId", q.siteId);
  if (q.start) params.set("start", q.start);
  if (q.end) params.set("end", q.end);
  return request<{ requests: OvertimeRequest[] }>(
    `/attendance/overtime?${params}`,
    {},
    t,
  ).then((r) => r.requests);
};
export const decideOvertime = (
  t: string,
  id: string,
  approve: boolean,
  note?: string,
) =>
  request<OvertimeRequest>(
    `/attendance/overtime/${id}/decide`,
    { method: "POST", body: JSON.stringify({ approve, note: note ?? null }) },
    t,
  );
export const requestOvertime = (
  t: string,
  reason: string,
  requestedAt?: string,
) =>
  request<OvertimeRequest>(
    "/attendance/overtime",
    { method: "POST", body: JSON.stringify({ reason, requestedAt }) },
    t,
  );

export const cancelLeave = (t: string, id: string) =>
  request<LeaveRequest>(`/leave/requests/${id}/cancel`, { method: "POST" }, t);

// ---- Maintenance ----
// Mirrors backend/src/app/api/v1/maintenance.py. The server decides who may do what from the
// organisation's maintenance policy; `capabilities` on a job only tells the screen what to offer.

export type MaintenanceState =
  | "reported"
  | "investigating"
  | "awaiting_quote"
  | "awaiting_approval"
  | "approved"
  | "scheduled"
  | "in_progress"
  | "awaiting_verification"
  | "completed"
  | "no_action"
  | "rejected"
  | "cancelled"
  | "rework";
export type MaintenanceSeverity = "low" | "medium" | "high" | "critical";
export type MaintenanceQueue =
  | "open"
  | "mine"
  | "need_quote"
  | "awaiting_approval"
  | "on_hold"
  | "scheduled"
  | "verify"
  | "payments"
  | "closed";
export type MaintenanceCapabilities = {
  report: boolean;
  handle: boolean;
  approve: boolean;
  pay: boolean;
  /** May skip steps or close a job before it is finished, with a reason. */
  override?: boolean;
};
export type MaintenanceFile = {
  filePath: string;
  fileName?: string;
  label?: string;
  kind?: string;
};
export type MaintenanceQuote = {
  id: string;
  contractorName: string;
  amount: number;
  depositAmount: number;
  revision: number;
  status:
    "submitted" | "approved" | "rejected" | "changes_requested" | "superseded";
  files: { filePath: string; fileName: string }[];
  decisionComment: string | null;
  selfApproved: boolean;
  reference?: string | null;
};
export type MaintenanceInvoice = {
  id: string;
  contractorName: string;
  kind: "deposit" | "invoice";
  number: string | null;
  amount: number;
  paidAmount: number;
  balance: number;
  state: "unpaid" | "pop_recorded" | "part_paid" | "paid" | "disputed";
  popFiles: { filePath: string; fileName: string; amount?: number }[];
  popForwardedAt: string | null;
  contractorAckAt: string | null;
};
export type MaintenanceHold = {
  id: string;
  reason: string;
  note: string;
  active: boolean;
  override: boolean;
  releasedAt: string | null;
};
export type ReminderPriority = "low" | "normal" | "high" | "urgent";
export type ReminderStatus = "pending" | "acknowledged" | "ignored" | "resolved";
export type MaintenanceReminder = {
  id: string;
  batchId: string;
  jobId: string;
  siteId: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  direction: "to_payer" | "to_handler";
  priority: ReminderPriority;
  message: string;
  stage: string;
  status: ReminderStatus;
  responseNote: string | null;
  respondedAt: string | null;
  createdAt: string;
};
export type PendingReminder = MaintenanceReminder & {
  jobTitle: string;
  siteName: string;
  jobState: string;
  /** Whether it must stop the person with a pop-up (priority at or above the site's setting). */
  popup: boolean;
};
export type ReminderAvailability = { ok: boolean; at: string | null; reason: string };
export type ReminderTarget = {
  userId: string;
  name: string;
  role: string;
  direction: "to_payer" | "to_handler";
  why: string;
  availability: Record<ReminderPriority, ReminderAvailability>;
};
/** Everything the Remind button needs, worked out by the server so no rule is repeated on the screen. */
export type JobReminders = {
  canSend: boolean;
  blockedReason: string;
  direction: "both" | "to_payers" | "to_handlers" | "off";
  popupFrom: ReminderPriority;
  dailyLeft: number;
  priorities: { id: ReminderPriority; label: string; waitMinutes: number; minMessage: number }[];
  targets: ReminderTarget[];
  waitingOnYou: MaintenanceReminder[];
  history: MaintenanceReminder[];
};
export type MaintenanceEvent = {
  id: string;
  kind: string;
  actorName: string | null;
  message: string;
  createdAt: string;
  data?: Record<string, unknown>;
};
export type MaintenanceJob = {
  /** How skipping works for this organisation: next stage only, or any step. */
  skipMode?: "next" | "choose";
  id: string;
  siteId: string;
  locationId: string | null;
  assetLabel: string | null;
  title: string;
  description: string;
  severity: MaintenanceSeverity;
  /** What the fault came from: a task (and one of its checklist items), an incident, or nothing. */
  origin?: {
    type?: "task" | "incident" | "adhoc";
    id?: string;
    checklistItemId?: string;
  };
  reporterId?: string;
  handlerId: string | null;
  path: "internal" | "contractor";
  state: MaintenanceState;
  diagnosis?: string;
  contractorId?: string | null;
  approval?: string;
  closedAt?: string | null;
  approvedAmount: number | null;
  /** What the job really cost, typed in when it was closed. May differ from the approved amount. */
  finalCost?: number | null;
  visitAt: string | null;
  evidence: { id: string; filePath: string; label: string }[];
  createdAt: string;
  updatedAt: string;
  activeHolds: number;
  clearedToProceed: boolean;
  clearedBlockers: string[];
  events?: MaintenanceEvent[];
  holds?: MaintenanceHold[];
  quotes?: MaintenanceQuote[];
  invoices?: MaintenanceInvoice[];
  capabilities?: MaintenanceCapabilities;
  reminders?: JobReminders;
};
export type MaintenanceContractor = {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  categories: string[];
  preferred: boolean;
  notes: string | null;
  active: boolean;
  jobs: number;
  openJobs: number;
  /** Only returned to people who pay for maintenance. */
  bankName?: string | null;
  bankBranchCode?: string | null;
  bankAccountNumber?: string | null;
};
export type MaintenanceContractorInput = {
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  categories?: string[];
  preferred?: boolean;
  notes?: string | null;
  bankName?: string | null;
  bankBranchCode?: string | null;
  bankAccountNumber?: string | null;
};

const maintenanceBody = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const listMaintenanceJobs = (
  token: string,
  /** "all" is every job, open or closed (used by reports). */
  queue: MaintenanceQueue | "all" = "open",
  /** One site, and jobs reported between two site-local days, up to 500 (for reports). */
  opts: { siteId?: string; start?: string; end?: string } = {},
) => {
  const params = new URLSearchParams({ queue });
  if (opts.siteId) params.set("siteId", opts.siteId);
  if (opts.start && opts.end) {
    params.set("start", opts.start);
    params.set("end", opts.end);
    params.set("limit", "500");
  }
  return request<MaintenanceJob[]>(`/maintenance/jobs?${params}`, {}, token);
};
/** Every job raised from one task, open or closed. */
export const listMaintenanceJobsForTask = (token: string, taskId: string) =>
  request<MaintenanceJob[]>(
    `/maintenance/jobs?taskId=${encodeURIComponent(taskId)}`,
    {},
    token,
  );
export const getMaintenanceJob = (token: string, id: string) =>
  request<MaintenanceJob>(`/maintenance/jobs/${id}`, {}, token);
export const createMaintenanceJob = (
  token: string,
  body: {
    siteId: string;
    locationId?: string | null;
    title: string;
    description?: string;
    severity?: MaintenanceSeverity;
    path?: "internal" | "contractor";
    origin?: {
      type: "task" | "incident" | "adhoc";
      id?: string;
      checklistItemId?: string;
    };
    photos?: MaintenanceFile[];
  },
) =>
  request<MaintenanceJob>(
    "/maintenance/jobs",
    maintenanceBody("POST", body),
    token,
  );
export const commentOnMaintenanceJob = (
  token: string,
  id: string,
  message: string,
  kind: "comment" | "supplier_response" | "supplier_refused" = "comment",
) =>
  request<MaintenanceJob>(
    `/maintenance/jobs/${id}/comments`,
    maintenanceBody("POST", { message, kind }),
    token,
  );
export const moveMaintenanceJob = (
  token: string,
  id: string,
  to: MaintenanceState,
  extra: {
    note?: string;
    finalCost?: number;
    visitAt?: string;
    override?: boolean;
  } = {},
) =>
  request<MaintenanceJob>(
    `/maintenance/jobs/${id}/transition`,
    maintenanceBody("POST", { to, ...extra }),
    token,
  );
export const addMaintenanceQuote = (
  token: string,
  id: string,
  body: {
    contractorId: string;
    reference?: string;
    amount: number;
    depositAmount?: number;
    files: MaintenanceFile[];
    supersedesId?: string;
  },
) =>
  request<MaintenanceJob>(
    `/maintenance/jobs/${id}/quotes`,
    maintenanceBody("POST", body),
    token,
  );
export const decideMaintenanceQuote = (
  token: string,
  id: string,
  quoteId: string,
  decision: "approve" | "reject" | "request_changes",
  comment = "",
) =>
  request<MaintenanceJob>(
    `/maintenance/jobs/${id}/quotes/${quoteId}/decision`,
    maintenanceBody("POST", { decision, comment }),
    token,
  );
export const recordMaintenancePop = (
  token: string,
  invoiceId: string,
  files: MaintenanceFile[],
  amount: number,
) =>
  request<MaintenanceInvoice>(
    `/maintenance/invoices/${invoiceId}/pop`,
    maintenanceBody("POST", { files, amount }),
    token,
  );
export const verifyMaintenancePayment = (token: string, invoiceId: string) =>
  request<MaintenanceInvoice>(
    `/maintenance/invoices/${invoiceId}/verify`,
    maintenanceBody("POST"),
    token,
  );
export const forwardMaintenancePop = (
  token: string,
  invoiceId: string,
  contractorAcknowledged = false,
) =>
  request<MaintenanceInvoice>(
    `/maintenance/invoices/${invoiceId}/forwarded`,
    maintenanceBody("POST", { contractorAcknowledged }),
    token,
  );
export const listMaintenanceContractors = (
  token: string,
  includeArchived = false,
) =>
  request<MaintenanceContractor[]>(
    `/maintenance/contractors${includeArchived ? "?includeArchived=true" : ""}`,
    {},
    token,
  );
export const createMaintenanceContractor = (
  token: string,
  body: MaintenanceContractorInput,
) =>
  request<MaintenanceContractor>(
    "/maintenance/contractors",
    maintenanceBody("POST", body),
    token,
  );
export const updateMaintenanceContractor = (
  token: string,
  id: string,
  changes: Partial<MaintenanceContractorInput> & { active?: boolean },
) =>
  request<MaintenanceContractor>(
    `/maintenance/contractors/${id}`,
    maintenanceBody("PATCH", changes),
    token,
  );
export const deleteMaintenanceContractor = (token: string, id: string) =>
  request<{ deleted: boolean; archived: boolean; name: string }>(
    `/maintenance/contractors/${id}`,
    maintenanceBody("DELETE"),
    token,
  );

// ---- Platform feedback inbox (Šoma360's own staff only) ----

export type FeedbackStatus = "new" | "seen" | "resolved";
export type PlatformFeedback = {
  id: string;
  tenantId: string;
  organisation: string;
  senderName: string;
  senderEmail: string | null;
  senderRole: string;
  category: "bug" | "idea" | "question" | "other";
  message: string;
  filePaths: string[];
  appVersion: string | null;
  platform: string | null;
  status: FeedbackStatus;
  starred: boolean;
  note: string;
  resolvedAt: string | null;
  createdAt: string;
};
export type PlatformFeedbackCounts = {
  open: number;
  new: number;
  seen: number;
  resolved: number;
  starred: number;
  thisWeek: number;
  openByCategory: Record<"bug" | "idea" | "question" | "other", number>;
};
export type PlatformFeedbackPage = {
  items: PlatformFeedback[];
  total: number;
  page: number;
  pageSize: number;
  counts: PlatformFeedbackCounts;
};

export function listPlatformFeedback(
  accessToken: string,
  query: {
    status?: FeedbackStatus | "open";
    category?: string;
    starred?: boolean;
    q?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.category) params.set("category", query.category);
  if (query.starred) params.set("starred", "true");
  if (query.q?.trim()) params.set("q", query.q.trim());
  params.set("page", String(query.page ?? 1));
  params.set("pageSize", String(query.pageSize ?? 30));
  return request<PlatformFeedbackPage>(
    `/platform/feedback?${params.toString()}`,
    {},
    accessToken,
  );
}
export function updatePlatformFeedback(
  accessToken: string,
  id: string,
  changes: { status?: FeedbackStatus; starred?: boolean; note?: string },
) {
  return request<PlatformFeedback>(
    `/platform/feedback/${id}`,
    { method: "PATCH", body: JSON.stringify(changes) },
    accessToken,
  );
}

/** The social media links shown on the landing pages. */
export function getSocialLinks() {
  return request<{ links: Record<string, string> }>("/auth/social-links", {});
}
/** Platform operators only: replace the links; an empty one is removed. */
export function setSocialLinks(accessToken: string, links: Record<string, string>) {
  return request<{ links: Record<string, string> }>(
    "/platform/social-links",
    { method: "PUT", body: JSON.stringify({ links }) },
    accessToken,
  );
}

export type MaintenanceSummary = Record<
  MaintenanceQueue | "critical",
  number
> & {
  /** Deposits and invoices not yet settled: how many are past their due date and the total still owing.
   * Zero for anyone who does not pay: money is only shown to the people who pay. */
  payments_overdue?: number;
  payments_owing?: number;
};
export const getMaintenanceSummary = (token: string) =>
  request<MaintenanceSummary>("/maintenance/summary", {}, token);
export const getMaintenanceMe = (token: string) =>
  request<{
    capabilities: MaintenanceCapabilities;
    policy: Record<string, unknown>;
  }>("/maintenance/me", {}, token);
export const sendMaintenanceReminder = (
  token: string,
  jobId: string,
  body: { priority: ReminderPriority; message: string; recipientIds: string[] },
) =>
  request<MaintenanceJob>(
    `/maintenance/jobs/${jobId}/reminders`,
    maintenanceBody("POST", body),
    token,
  );
export const listPendingMaintenanceReminders = (token: string) =>
  request<{ count: number; popupCount: number; items: PendingReminder[] }>(
    "/maintenance/reminders/pending",
    {},
    token,
  );
export const respondMaintenanceReminder = (
  token: string,
  id: string,
  body: { action: "acknowledge" | "ignore"; reason?: string },
) =>
  request<{ id: string; status: ReminderStatus; jobId: string }>(
    `/maintenance/reminders/${id}/respond`,
    maintenanceBody("POST", body),
    token,
  );
export type ReminderSettingsInput = {
  direction?: "both" | "to_payers" | "to_handlers" | "off";
  cooldownMinutes?: Record<ReminderPriority, number>;
  popupFrom?: ReminderPriority;
  maxPerJobPerDay?: number;
  sites?: Record<
    string,
    { direction: "both" | "to_payers" | "to_handlers" | "off" } | null
  >;
};
export const saveMaintenanceReminderSettings = (
  token: string,
  body: ReminderSettingsInput,
) =>
  request<{
    reminders: Record<string, unknown>;
    reminderSites: Record<string, { direction: string }>;
  }>(
    "/maintenance/reminder-settings",
    maintenanceBody("PUT", body),
    token,
  );

export type MaintenanceGrants = {
  access: boolean;
  handle: boolean;
  approve: boolean;
  pay: boolean;
  override: boolean;
};
export type MaintenancePerson = {
  id: string;
  name: string;
  role: string;
  rank: number;
  siteIds: string[];
  /** Administrators and operations managers have everything by role. */
  byRole: boolean;
  grants: MaintenanceGrants;
  effective: MaintenanceGrants;
  canBeGivenApprovalAndPay: boolean;
};
export const listMaintenancePeople = (token: string) =>
  request<MaintenancePerson[]>("/maintenance/people", {}, token);
export const setMaintenanceAccess = (
  token: string,
  userId: string,
  grants: Partial<Record<"access" | "handle" | "approve" | "pay" | "override", boolean>>,
) =>
  request<{ userId: string; maintenance: Record<string, boolean> }>(
    `/maintenance/grants/${userId}`,
    { method: "PUT", body: JSON.stringify(grants) },
    token,
  );
export const setMaintenanceSkipMode = (token: string, skipMode: "next" | "choose") =>
  request<{ skipMode: "next" | "choose" }>(
    "/maintenance/skip-mode",
    { method: "PUT", body: JSON.stringify({ skipMode }) },
    token,
  );

// ---- Noticeboard ----

export type NoticeCategory =
  | "general"
  | "meeting"
  | "safety"
  | "schedule_change"
  | "policy"
  | "celebration";
export type NoticeStatus = "draft" | "published" | "archived" | "cancelled";
export type NoticeAudience = { all: boolean; siteIds: string[]; roles: string[]; userIds: string[] };
export type NoticeAttachment = { url: string; name: string; type: string };
export type NoticeRecurrence = { weekdays: number[]; until: string };
export type NoticeReminder = "1d" | "1h" | "morning";

export type Notice = {
  id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  audience: NoticeAudience;
  startDate: string | null;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  recurrence: NoticeRecurrence | null;
  /** Today or the next day it applies on. */
  nextDate: string | null;
  /** "Tue 8 Dec 08:00", "Every Tue", or empty for a notice with no date. */
  whenText: string;
  pinned: boolean;
  requiresAck: boolean;
  alsoEmail: boolean;
  reminders: NoticeReminder[];
  attachments: NoticeAttachment[];
  status: NoticeStatus;
  publishedAt: string | null;
  createdAt: string;
  createdBy: string;
  authorName: string;
  authorRole: string;
  read: boolean;
  acked: boolean;
  /** This person has been asked to acknowledge and has not. */
  needsAck: boolean;
  canManage: boolean;
  live: boolean;
  /** Only for the author and managers. */
  recipientCount?: number;
  readCount?: number;
  ackCount?: number;
};

export type NoticeInput = {
  title: string;
  body: string;
  category: NoticeCategory;
  audience: NoticeAudience;
  startDate: string | null;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  recurrence: NoticeRecurrence | null;
  pinned: boolean;
  requiresAck: boolean;
  alsoEmail: boolean;
  reminders: NoticeReminder[];
  attachments: NoticeAttachment[];
};

export type NoticeCalendarEntry = {
  id: string;
  title: string;
  category: NoticeCategory;
  date: string;
  startTime: string | null;
  endTime: string | null;
  read: boolean;
  needsAck: boolean;
};

export type NoticeReceipts = {
  requiresAck: boolean;
  total: number;
  read: number;
  acked: number;
  people: {
    userId: string;
    name: string;
    role: string;
    state: "unread" | "read" | "acked";
    readAt: string | null;
    ackedAt: string | null;
  }[];
};

export type NoticeScope = "board" | "drafts" | "archived";

export const listNotices = (t: string, q: { scope?: NoticeScope; siteId?: string; category?: string } = {}) => {
  const params = new URLSearchParams();
  if (q.scope) params.set("scope", q.scope);
  if (q.siteId) params.set("siteId", q.siteId);
  if (q.category) params.set("category", q.category);
  return request<Notice[]>(`/notices?${params}`, {}, t);
};
export const getNoticeUnreadCount = (t: string) =>
  request<{ count: number }>("/notices/unread-count", {}, t);
export const listNoticeCalendar = (t: string, start: string, end: string) =>
  request<NoticeCalendarEntry[]>(`/notices/calendar?start=${start}&end=${end}`, {}, t);
export const getNotice = (t: string, id: string) => request<Notice>(`/notices/${id}`, {}, t);
export const createNotice = (t: string, input: NoticeInput, publish: boolean) =>
  request<Notice>("/notices", { method: "POST", body: JSON.stringify({ ...input, publish }) }, t);
export const updateNotice = (t: string, id: string, input: NoticeInput, notifyChange: boolean) =>
  request<Notice>(
    `/notices/${id}`,
    { method: "PATCH", body: JSON.stringify({ ...input, notifyChange }) },
    t,
  );
export const publishNotice = (t: string, id: string) =>
  request<Notice>(`/notices/${id}/publish`, { method: "POST" }, t);
export const archiveNotice = (t: string, id: string) =>
  request<Notice>(`/notices/${id}/archive`, { method: "POST" }, t);
export const cancelNotice = (t: string, id: string) =>
  request<Notice>(`/notices/${id}/cancel`, { method: "POST" }, t);
export const deleteNoticeDraft = (t: string, id: string) =>
  request<void>(`/notices/${id}`, { method: "DELETE" }, t);
export const acknowledgeNotice = (t: string, id: string) =>
  request<Notice>(`/notices/${id}/ack`, { method: "POST" }, t);
export const getNoticeReceipts = (t: string, id: string) =>
  request<NoticeReceipts>(`/notices/${id}/receipts`, {}, t);
export const nudgeNotice = (t: string, id: string) =>
  request<{ sent: number }>(`/notices/${id}/nudge`, { method: "POST" }, t);
export const refreshNoticeAudience = (t: string, id: string) =>
  request<{ added: number }>(`/notices/${id}/refresh-audience`, { method: "POST" }, t);

// ---- Events ----

export type EventStatus = "draft" | "scheduled" | "live" | "closed" | "archived";
export type EventPhase = "upcoming" | "build" | "live" | "teardown" | "ended";
export type EventScope = "current" | "drafts" | "past" | "all";
export type SomaEvent = {
  id: string;
  name: string;
  description: string;
  venue: string;
  timezone: string;
  expectedAttendance: number | null;
  buildStart: string;
  liveStart: string;
  liveEnd: string;
  teardownEnd: string;
  siteIds: string[];
  sites: { id: string; name: string }[];
  ownSites: boolean;
  /** Module keys switched on in the event's own workspace. */
  modules: string[];
  /** Whether the event's own workspace (its own organisation) has been made: on publish. */
  hasWorkspace: boolean;
  /** The signed-in person (not a manager) has been put on the event and can open its workspace. */
  isMember: boolean;
  status: EventStatus;
  /** Only for a published event: where "now" falls in its timeline. */
  phase: EventPhase | null;
  clonedFrom: string | null;
  wentLiveAt: string | null;
  closedAt: string | null;
  createdAt: string;
};
/** The moments are wall-clock times in `timezone` ("YYYY-MM-DDTHH:mm"); the server turns them into UTC. */
export type EventInput = {
  name: string;
  description: string;
  venue: string;
  timezone: string;
  expectedAttendance: number | null;
  buildStart: string | null;
  liveStart: string;
  liveEnd: string;
  teardownEnd: string | null;
  siteIds: string[];
  ownSites: boolean;
  modules: string[];
};

export type EventWorkspaceGrant = {
  accessToken: string;
  expiresIn: number;
  tenantId: string;
  tenantName: string;
  eventId: string;
  readOnly: boolean;
};

/** One of the organiser's people, and whether they are on the event. */
export type EventPerson = { id: string; name: string; email: string; role: string; onEvent: boolean };

export const listEventPeople = (t: string, id: string) => request<EventPerson[]>(`/events/${encodeURIComponent(id)}/people`, {}, t);
/** Puts exactly these people on the event; anyone left out comes off. */
export const setEventPeople = (t: string, id: string, userIds: string[]) =>
  request<{ added: number; removed: number; kept: number }>(`/events/${encodeURIComponent(id)}/people`, { method: "PUT", body: JSON.stringify({ userIds }) }, t);

/** One of the organisation's sites, and whether it has been brought into the event. */
export type EventOrgSite = { id: string; name: string; address: string; active: boolean; rooms: number; inEvent: boolean };
export type BroughtInTally = { sites: number; rooms: number; checklists: number; stockItems: number; menuItems: number };

export const listEventOrgSites = (t: string, id: string) => request<EventOrgSite[]>(`/events/${encodeURIComponent(id)}/org-sites`, {}, t);
/** Copies these sites, with their rooms, tables, menus and setup, into the event's workspace. */
export const bringSitesIntoEvent = (t: string, id: string, siteIds: string[]) =>
  request<BroughtInTally>(`/events/${encodeURIComponent(id)}/org-sites`, { method: "POST", body: JSON.stringify({ siteIds }) }, t);

/** The event modules the organiser's plan allows, in display order. */
export const listEventModuleChoices = (t: string) => request<string[]>("/events/modules", {}, t);

/** A short-lived session inside the event's own workspace, as the signed-in manager. Like a support session it has
 * no refresh token: renew it with refreshImpersonation while it is in use. */
export async function enterEventWorkspace(t: string, id: string) {
  const result = await request<EventWorkspaceGrant>(`/events/${encodeURIComponent(id)}/enter`, { method: "POST" }, t);
  impersonationTokens.add(result.accessToken);
  return result;
}

export const listEvents = (t: string, scope: EventScope = "current") =>
  request<SomaEvent[]>(`/events?${new URLSearchParams({ scope })}`, {}, t);
export const getEvent = (t: string, id: string) => request<SomaEvent>(`/events/${encodeURIComponent(id)}`, {}, t);
export const createEvent = (t: string, input: EventInput, publish: boolean) =>
  request<SomaEvent>("/events", { method: "POST", body: JSON.stringify({ ...input, publish }) }, t);
export const updateEvent = (t: string, id: string, input: EventInput) =>
  request<SomaEvent>(`/events/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) }, t);
export const publishEvent = (t: string, id: string) =>
  request<SomaEvent>(`/events/${encodeURIComponent(id)}/publish`, { method: "POST" }, t);
export const goLiveEvent = (t: string, id: string) =>
  request<SomaEvent>(`/events/${encodeURIComponent(id)}/go-live`, { method: "POST" }, t);
export const closeEvent = (t: string, id: string) =>
  request<SomaEvent>(`/events/${encodeURIComponent(id)}/close`, { method: "POST" }, t);
export const archiveEvent = (t: string, id: string) =>
  request<SomaEvent>(`/events/${encodeURIComponent(id)}/archive`, { method: "POST" }, t);
export const cloneEvent = (t: string, id: string, body: { name?: string; liveStart: string; siteIds?: string[] }) =>
  request<SomaEvent>(`/events/${encodeURIComponent(id)}/clone`, { method: "POST", body: JSON.stringify(body) }, t);
export const deleteEventDraft = (t: string, id: string) =>
  request<void>(`/events/${encodeURIComponent(id)}`, { method: "DELETE" }, t);


// ---- Order verification ----

export interface VerificationWorkflow {
  id: string;
  siteId: string | null;
  name: string;
  description: string;
  steps: VerificationStep[];
  version: number;
  isActive: boolean;
}

export interface VerificationRunReceipt {
  id: string;
  reference: string | null;
  workflowName: string;
  submittedAt: string;
}

export const listAvailableVerificationWorkflows = (token: string) =>
  request<VerificationWorkflow[]>("/verification/workflows/available", {}, token);

/** Name the person behind a staff QR. Rejects when the code is not from this organisation. */
export const resolveVerificationScan = (token: string, value: string) =>
  request<{ userId: string; name: string; role: string }>(
    "/verification/scan/resolve",
    { method: "POST", body: JSON.stringify({ value }) },
    token,
  );

export const submitVerificationRun = (
  token: string,
  body: {
    workflowId: string;
    idempotencyKey: string;
    siteId?: string | null;
    startedAt?: string;
    answers: ReturnType<typeof buildVerificationAnswers>;
  },
) => request<VerificationRunReceipt>("/verification/runs", { method: "POST", body: JSON.stringify(body) }, token);

export interface VerificationRunAnswer {
  stepId: string;
  type: VerificationStep["type"];
  label: string;
  value?: string | boolean;
  filePaths?: string[];
  scan?: { value: string; userId?: string; name?: string };
  signoff?: {
    name: string | null;
    mode: string;
    path: string | null;
    width: number | null;
    height: number | null;
    signedAt: string;
  };
}

export interface VerificationRunRecord {
  id: string;
  reference: string | null;
  siteName: string;
  workflowName: string;
  operatorName: string;
  answers: VerificationRunAnswer[];
  submittedAt: string;
}

/** Orders in a date range. For floor staff the server returns only the orders they verified themselves. */
export const listVerificationRuns = (
  token: string,
  filters: { startDate: string; endDate: string; q?: string },
) => {
  const params = new URLSearchParams({ startDate: filters.startDate, endDate: filters.endDate });
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  return request<{ total: number; truncated: boolean; runs: VerificationRunRecord[] }>(
    `/verification/runs?${params}`,
    {},
    token,
  );
};


// ---- Task workflows ----
// A task made from a workflow is worked item by item. These mirror the web client's functions of the same
// names (lib/smartclean/api.ts). Making the tasks and designing the workflows is done on the web.

/** Sign off one of your own items. `actionAt` and `offlineRecorded` are set when it was signed offline. */
export const signWorkflowItem = (accessToken: string, taskId: string, itemId: string, body: WorkflowSignPayload) =>
  request<Task>(
    `/task-workflows/tasks/${encodeURIComponent(taskId)}/items/${encodeURIComponent(itemId)}/signoff`,
    { method: "POST", body: JSON.stringify(body) },
    accessToken,
  );

/** Supervisor: send a signed item back to be redone, with the reason. */
export const returnWorkflowItem = (accessToken: string, taskId: string, itemId: string, note: string) =>
  request<Task>(
    `/task-workflows/tasks/${encodeURIComponent(taskId)}/items/${encodeURIComponent(itemId)}/return`,
    { method: "POST", body: JSON.stringify({ note }) },
    accessToken,
  );

/** Supervisor or above: who could take over on this task, booked staff first. */
export const getWorkflowCandidatesForTask = (accessToken: string, taskId: string) =>
  request<WorkflowCandidates>(`/task-workflows/tasks/${encodeURIComponent(taskId)}/candidates`, {}, accessToken);

/** Supervisor or above: swap who does one item, or everything a person has not yet signed. */
export const replaceWorkflowPerson = (
  accessToken: string,
  taskId: string,
  body: { assigneeId: string; reason: string; itemId?: string; fromUserId?: string; allowUnbooked?: boolean },
) =>
  request<Task>(
    `/task-workflows/tasks/${encodeURIComponent(taskId)}/replace`,
    { method: "POST", body: JSON.stringify(body) },
    accessToken,
  );

/** The task's supervisor (or a manager): sign the whole task off once every item is signed. */
export const signOffWorkflowTask = (
  accessToken: string,
  taskId: string,
  body: { signoff?: WorkflowSignPayload["signoff"] },
) =>
  request<Task>(
    `/task-workflows/tasks/${encodeURIComponent(taskId)}/signoff`,
    { method: "POST", body: JSON.stringify(body) },
    accessToken,
  );

// ---- Games (pool tables). Mirrors the web client's section of the same name. ----

export type TournamentFormat = "single_elim" | "round_robin";
export type GameStatus = "draft" | "registration" | "closed" | "running" | "completed" | "cancelled";

export interface GameSummary {
  id: string;
  name: string;
  /** "tournament" or "trivia". */
  gameType?: string;
  /** The game's settings, including any entry fee and registration requirements. */
  config?: GameConfig;
  format: TournamentFormat;
  status: GameStatus;
  siteId: string;
  startsAt: string;
  endsAt: string | null;
  maxPlayers: number | null;
  tableCount: number;
  entrantCount: number;
}

export interface GamePlayer {
  /** Joined with just a name: no email. */
  isGuest?: boolean;
  id: string;
  name: string;
  username: string;
  seed?: number | null;
  /** Set when the player was invited because of a finish in this other game (a super tournament). */
  qualifiedFromGameId?: string | null;
  /** Staff only: where this player stands on the entry fee. */
  payment?: EntryPayment;
}

export interface TournamentMatch {
  round: number;
  position: number;
  a: string | null;
  b: string | null;
  winner: string | null;
  status: "pending" | "ready" | "done" | "bye";
  tableId: string | null;
  /** How many frames the match is the best of (1 = a single game). */
  votes?: { a: number; b: number };
  bestOf: number;
  aScore: number;
  bScore: number;
  /** Who won each frame, in order. Empty for a single game or a result entered directly. */
  series: ("a" | "b")[];
}

/** Who a game invites from other games' results (a "super tournament"). */
export interface QualificationRule {
  source: {
    types: string[];
    period: "month" | "previous_month" | "season" | "custom";
    sites: "same" | "all";
    from?: string;
    to?: string;
  };
  take: "winners" | "top_n";
  n?: number;
}

/** An entry fee. There is no card gateway: "card", "cash" and "eft" say how a player means to pay, the host's
 * instructions and optional pay link say how, and staff confirm the payment. */
export type EntryPaymentMethod = "card" | "cash" | "eft";
export interface PaymentConfig {
  feeMinor: number;
  currency: string;
  methods: EntryPaymentMethod[];
  recommended?: EntryPaymentMethod;
  instructions?: string;
  link?: string;
  requirePaidToStart: boolean;
}
/** What a game asks players for beyond a username and email. */
export interface RegistrationConfig {
  fullName: boolean;
  phone: "off" | "optional" | "required";
}
export type PaymentStatus = "none" | "pending" | "paid" | "waived" | "refund_due" | "refunded";
export interface EntryPayment {
  status: PaymentStatus;
  method: EntryPaymentMethod | null;
  paidMinor: number | null;
  refundedMinor?: number | null;
  note?: string | null;
}
/** A player owed money back (paid, then left or the game was cancelled) or already refunded. */
export interface GameRefund {
  playerId: string;
  name: string;
  status: "refund_due" | "refunded";
  method: EntryPaymentMethod | null;
  paidMinor: number | null;
  refundedMinor: number | null;
  note: string | null;
}

/** The banner behind a game's page: theme colours, one colour, or a picture. */
export interface BannerConfig {
  mode: "theme" | "color" | "image";
  color?: string;
  /** A path from uploadImage. */
  image?: string;
  /** How much to darken a picture so the text stays readable, 0 to 80. */
  darken?: number;
}

export type GameConfig = {
  banner?: BannerConfig;
  format?: TournamentFormat;
  match?: MatchConfig;
  qualification?: QualificationRule;
  payment?: PaymentConfig;
  registration?: RegistrationConfig;
} & Record<string, unknown>;

/** Match length for a tournament: best of N for every match, longer later rounds optional (knockout only). */
export interface MatchConfig {
  bestOf: number;
  perRound?: { final?: number; semi?: number; quarter?: number };
}

export interface TournamentStanding {
  playerId: string;
  framesFor: number;
  framesAgainst: number;
  placement: number;
  played: number;
  wins: number;
  losses: number;
  points: number;
  champion: boolean;
}

/** The head-to-head card shown before a match. `secondsLeft` is how long it stays up. */
export interface VersusCard {
  id: string;
  secondsLeft: number;
  gameName: string;
  format: TournamentFormat;
  round: number;
  rounds: number;
  bestOf: number;
  aScore: number;
  bScore: number;
  tableName: string | null;
  a: { name: string; username: string };
  b: { name: string; username: string };
  /** Past meetings, winning runs and titles. */
  form?: {
    meetings: { a: number; b: number };
    a: { streak: number; titles: number };
    b: { streak: number; titles: number };
  };
}

export interface CelebrationCard {
  id: string;
  secondsLeft: number;
  kind: "advance" | "champion";
  gameName: string;
  format: TournamentFormat;
  round: number;
  rounds: number;
  name: string;
  username: string;
}

export interface GameView {
  id: string;
  /** Set while a versus reveal is showing. Missing from an older backend. */
  /** Staff only: the page anyone can watch and join from. */
  watchUrl?: string;
  versus?: VersusCard | null;
  celebration?: CelebrationCard | null;
  guessers?: { name: string; username: string; correct: number; total: number }[];
  /** Bracket games only. */
  predictions?: { enabled: boolean; closeMinutes: number };
  /** Returned by the first "Show VS" of a match: who got the "You're up" notification. */
  called?: { reached: string[]; notReached: string[] };
  name: string;
  format: TournamentFormat;
  config: GameConfig;
  gameType?: string;
  /** Fields a game type adds to the view; trivia's questions, current question and scores. */
  extra?: TriviaExtra;
  /** Staff only, for a game with an entry fee. */
  paymentSummary?: {
    feeMinor: number;
    currency: string;
    paid: number;
    pending: number;
    waived: number;
    collectedMinor: number;
    refundDue: number;
    refundDueMinor: number;
    refunded: number;
    refundedMinor: number;
  };
  /** Staff only: who is owed a refund or has had one. */
  refunds?: GameRefund[];
  seasonId: string | null;
  status: GameStatus;
  siteId: string;
  siteName: string;
  maxPlayers: number | null;
  startsAt: string;
  endsAt: string | null;
  tables: { id: string; name: string }[];
  entrantCount: number;
  players: Record<string, GamePlayer>;
  entrants: GamePlayer[];
  rounds: number;
  matches: TournamentMatch[];
  standings: TournamentStanding[];
  /** Staff only: what may still be changed, and when the time and match format lock. */
  edit?: GameEditState;
  /** Only on the reply to an edit that told the registered players: how many were reached. */
  notified?: { email: number; push: number };
}

export interface GameEditState {
  canEdit: boolean;
  /** Minutes before the start at which the time and match format lock; 0 means only once the game starts. */
  lockMinutes: number;
  structureLocksAt: string | null;
  structureLocked: boolean;
  /** Whether the game has a bracket format (a tournament). */
  hasMatchFormat: boolean;
}

export interface GameEditInput {
  name?: string;
  startsAt?: string;
  endsAt?: string;
  maxPlayers?: number;
  seasonId?: string;
  clearSeason?: boolean;
  clearEnd?: boolean;
  clearMax?: boolean;
  format?: TournamentFormat;
  match?: MatchConfig;
  /** Tell the registered players when the time or format changes. The server's default is yes. */
  notifyPlayers?: boolean;
}

export interface GameLeaderboardEntry {
  rank: number;
  playerId: string;
  name: string;
  username: string;
  games: number;
  played: number;
  wins: number;
  points: number;
  titles: number;
  winRate: number;
}

export interface PoolTableChoice {
  id: string;
  name: string;
  hasQr: boolean;
  heldBy: { id: string; name: string; status: GameStatus } | null;
}

const tn = "/games";
const jsonBody = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });

export const getGameRights = (t: string) =>
  request<{ canRun: boolean; canManageAccess: boolean }>(`${tn}/me`, {}, t);
export const listGames = (t: string) => request<GameSummary[]>(tn, {}, t);
export const getGame = (t: string, id: string) => request<GameView>(`${tn}/${id}`, {}, t);
export const listPoolTables = (t: string, siteId: string) =>
  request<PoolTableChoice[]>(`${tn}/pool-tables?siteId=${encodeURIComponent(siteId)}`, {}, t);
export const createGame = (
  t: string,
  input: {
    /** Blank is fine when a template supplies the name pattern. */
    name: string;
    templateId?: string | null;
    seasonId?: string | null;
    /** "tournament" (default) or "trivia". */
    gameType?: string;
    format?: TournamentFormat;
    /** Type settings; for a tournament, `{ match: { bestOf: 3, perRound: { final: 5 } } }`. */
    config?: Record<string, unknown>;
    siteId: string;
    locationIds: string[];
    startsAt: string;
    endsAt?: string | null;
    maxPlayers?: number | null;
    openRegistration: boolean;
    takeTables: boolean;
  },
) => request<GameView>(tn, jsonBody("POST", input), t);
// ---- Players (staff view). Mirrors the web client. ----

export interface GameHistory {
  games: {
    id: string;
    name: string;
    gameType: string;
    status: GameStatus;
    siteId: string;
    startsAt: string;
    placement: number | null;
    champion: boolean;
    played: number;
    wins: number;
    qualified: boolean;
  }[];
  trophies: { games: number; wins: number; played: number; titles: number };
  visits: {
    sessionId: string;
    tableName: string;
    siteName: string;
    startedAt: string;
    endedAt: string | null;
    items: number;
    totalMinor: number;
  }[];
}

export interface StaffPlayer {
  /** Joined with just a name: no email. */
  isGuest?: boolean;
  id: string;
  username: string;
  displayName: string;
  email: string;
  phone: string | null;
  status: "active" | "blocked";
  marketingOptIn: boolean;
  createdAt: string;
  lastSeenAt: string | null;
}

export const listGamePlayers = (t: string, opts: { q?: string; limit?: number; offset?: number } = {}) => {
  const qs = new URLSearchParams();
  if (opts.q) qs.set("q", opts.q);
  if (opts.limit) qs.set("limit", String(opts.limit));
  if (opts.offset) qs.set("offset", String(opts.offset));
  const tail = qs.toString();
  return request<{ total: number; players: StaffPlayer[] }>(`${tn}/players${tail ? `?${tail}` : ""}`, {}, t);
};
export const getGamePlayer = (t: string, id: string) =>
  request<GameHistory & { player: StaffPlayer }>(`${tn}/players/${encodeURIComponent(id)}`, {}, t);
export const setGamePlayerBlocked = (t: string, id: string, blocked: boolean) =>
  request<{ player: StaffPlayer }>(`${tn}/players/${encodeURIComponent(id)}/status`, jsonBody("PUT", { blocked }), t);

// ---- Announcements, series, account tools ----

/** What a passive channel (wall screen, table QR page, /play) shows of an announcement. */
export interface GameAnnouncementNote {
  id: string;
  kind: AnnouncementKind;
  title: string;
  body: string;
  gameId: string | null;
  publishAt: string;
}

export type AnnouncementKind = "game_night" | "tournament" | "result" | "general";
export type AnnouncementChannel = "email" | "web_push" | "wall_screen" | "qr_page";
export type ReminderKind = "1d" | "1h" | "morning";

export interface GameAnnouncement {
  id: string;
  siteId: string | null;
  gameId: string | null;
  gameName: string | null;
  kind: AnnouncementKind;
  title: string;
  body: string;
  channels: AnnouncementChannel[];
  reminders: ReminderKind[];
  audience: { scope: "site" | "all"; gameType?: string };
  publishAt: string;
  expiresAt: string | null;
  status: "scheduled" | "sent" | "cancelled";
  sentAt: string | null;
  stats: { emailed?: number; pushed?: number };
}

export interface AnnouncementInput {
  siteId?: string | null;
  gameId?: string | null;
  kind: AnnouncementKind;
  title: string;
  body: string;
  channels: AnnouncementChannel[];
  reminders: ReminderKind[];
  audience?: { scope: "site" | "all"; gameType?: string } | null;
  publishAt?: string | null;
  expiresAt?: string | null;
}

export const listGameAnnouncements = (
  t: string,
  opts: { siteId?: string; status?: string } = {},
) => {
  const qs = new URLSearchParams();
  if (opts.siteId) qs.set("siteId", opts.siteId);
  if (opts.status) qs.set("status", opts.status);
  const tail = qs.toString();
  return request<GameAnnouncement[]>(`${tn}/announcements${tail ? `?${tail}` : ""}`, {}, t);
};
export const createGameAnnouncement = (t: string, input: AnnouncementInput) =>
  request<GameAnnouncement>(`${tn}/announcements`, jsonBody("POST", input), t);
export const cancelGameAnnouncement = (t: string, id: string) =>
  request<GameAnnouncement>(`${tn}/announcements/${id}/cancel`, { method: "POST" }, t);
export const announcementAudienceCount = (
  t: string,
  opts: { siteId?: string; scope: "site" | "all"; gameType?: string },
) => {
  const qs = new URLSearchParams({ scope: opts.scope });
  if (opts.siteId) qs.set("siteId", opts.siteId);
  if (opts.gameType) qs.set("gameType", opts.gameType);
  return request<{ count: number }>(`${tn}/announcements/audience?${qs}`, {}, t);
};
export const announceGame = (t: string, gameId: string, publishAt?: string | null) =>
  request<GameAnnouncement>(
    `${tn}/${gameId}/announce`,
    jsonBody("POST", { publishAt: publishAt ?? null }),
    t,
  );

export interface GameCalendar {
  games: {
    id: string;
    name: string;
    gameType: string;
    status: GameStatus;
    siteId: string;
    startsAt: string;
  }[];
  announcements: {
    id: string;
    title: string;
    kind: AnnouncementKind;
    status: string;
    gameId: string | null;
    publishAt: string;
  }[];
}
export const getGameCalendar = (
  t: string,
  opts: { siteId?: string; from?: string; to?: string } = {},
) => {
  const qs = new URLSearchParams();
  if (opts.siteId) qs.set("siteId", opts.siteId);
  if (opts.from) qs.set("from", opts.from);
  if (opts.to) qs.set("to", opts.to);
  const tail = qs.toString();
  return request<GameCalendar>(`${tn}/calendar${tail ? `?${tail}` : ""}`, {}, t);
};

export interface SeriesRule {
  every: "week" | "month_first" | "month_last";
  /** Monday is 0. */
  weekday: number;
  time: string;
  leadDays: number;
}
export interface GameSeries {
  id: string;
  siteId: string;
  name: string;
  templateId: string;
  rule: SeriesRule;
  locationIds: string[];
  announce: boolean;
  active: boolean;
  lastDate: string | null;
}
export const listGameSeries = (t: string, siteId?: string) =>
  request<GameSeries[]>(
    `${tn}/series${siteId ? `?siteId=${encodeURIComponent(siteId)}` : ""}`,
    {},
    t,
  );
export const createGameSeries = (
  t: string,
  input: {
    siteId: string;
    name: string;
    templateId: string;
    rule: SeriesRule;
    locationIds: string[];
    announce: boolean;
  },
) => request<GameSeries>(`${tn}/series`, jsonBody("POST", input), t);
export const updateGameSeries = (
  t: string,
  id: string,
  input: { name?: string; rule?: SeriesRule; announce?: boolean; active?: boolean },
) => request<GameSeries>(`${tn}/series/${id}`, jsonBody("PATCH", input), t);

export const mergeGamePlayers = (t: string, sourceId: string, intoId: string) =>
  request<{ player: StaffPlayer }>(`${tn}/players/${sourceId}/merge`, jsonBody("POST", { intoId }), t);


// ---- Trivia ----

export interface TriviaQuestionInput {
  text: string;
  options: string[];
  correctIndex: number;
  points: number;
  timeLimitS: number;
}
export interface TriviaQuestionView {
  id: string;
  position: number;
  text: string;
  options: string[];
  points: number;
  timeLimitS: number;
  /** Absent in a player's view until the answer is revealed. */
  correctIndex?: number;
}
export interface TriviaCurrent extends TriviaQuestionView {
  status: "open" | "closed" | "revealed";
  secondsLeft: number | null;
  answered: number;
  counts: number[] | null;
}
export interface TriviaScore {
  playerId: string;
  name: string;
  username: string;
  score: number;
  placement: number;
  correct: number;
  answered: number;
}
export interface TriviaExtra {
  total: number;
  speedBonus: boolean;
  current: TriviaCurrent | null;
  /** Staff only. */
  questions: TriviaQuestionView[];
  scoreboard: TriviaScore[];
  finished: boolean;
}
export interface QuestionSet {
  id: string;
  name: string;
  category: string;
  siteId: string | null;
  archived: boolean;
  count: number;
  questions: TriviaQuestionInput[];
}

export const getTriviaGame = (t: string, id: string) =>
  request<GameView>(`${tn}/${id}/trivia`, {}, t);
export const setTriviaQuestions = (t: string, id: string, questions: TriviaQuestionInput[]) =>
  request<GameView>(`${tn}/${id}/trivia/questions`, jsonBody("PUT", { questions }), t);
export const importTriviaSet = (t: string, id: string, setId: string, replace: boolean) =>
  request<GameView>(`${tn}/${id}/trivia/import`, jsonBody("POST", { setId, replace }), t);
export const saveTriviaSet = (
  t: string,
  id: string,
  input: { name: string; category?: string; siteOnly: boolean },
) => request<QuestionSet>(`${tn}/${id}/trivia/save-set`, jsonBody("POST", input), t);
export const triviaHost = (t: string, id: string, action: "next" | "close" | "reveal" | "finish") =>
  request<GameView>(`${tn}/${id}/trivia/${action}`, { method: "POST" }, t);
export const listQuestionSets = (
  t: string,
  opts: { siteId?: string; includeArchived?: boolean } = {},
) => {
  const qs = new URLSearchParams();
  if (opts.siteId) qs.set("siteId", opts.siteId);
  if (opts.includeArchived) qs.set("includeArchived", "true");
  const tail = qs.toString();
  return request<QuestionSet[]>(`${tn}/trivia/sets${tail ? `?${tail}` : ""}`, {}, t);
};
export const createQuestionSet = (
  t: string,
  input: {
    name: string;
    category?: string;
    siteId?: string | null;
    questions: TriviaQuestionInput[];
  },
) => request<QuestionSet>(`${tn}/trivia/sets`, jsonBody("POST", input), t);
export const updateQuestionSet = (
  t: string,
  id: string,
  input: {
    name?: string;
    category?: string;
    questions?: TriviaQuestionInput[];
    archived?: boolean;
  },
) => request<QuestionSet>(`${tn}/trivia/sets/${id}`, jsonBody("PATCH", input), t);
export const parseTriviaCsv = (t: string, csv: string) =>
  request<{ questions: TriviaQuestionInput[] }>(`${tn}/trivia/csv`, jsonBody("POST", { csv }), t);


/** Staff record an entry fee as paid (how, and how much), waived, or still pending. */
export const setEntryPayment = (
  t: string,
  gameId: string,
  playerId: string,
  input: { status: "paid" | "pending" | "waived" | "refunded"; method?: EntryPaymentMethod; amountMinor?: number; note?: string },
) => request<GameView>(`${tn}/${gameId}/entrants/${playerId}/payment`, jsonBody("PUT", input), t);

// ---- Seasons and qualification. Mirrors the web client. ----

export interface GameSeason {
  id: string;
  name: string;
  /** Null for a season across the whole organisation. */
  siteId: string | null;
  startsAt: string;
  endsAt: string;
  /** Points per placement, as a string key ("1": 10). */
  points: Record<string, number>;
  customPoints: boolean;
  archived: boolean;
  current: boolean;
}

export interface SeasonInput {
  name: string;
  siteId?: string | null;
  startsAt: string;
  endsAt: string;
  points?: Record<string, number> | null;
}

export interface SeasonLeaderboard {
  season: GameSeason;
  games: number;
  entries: (GameLeaderboardEntry & { playerId: string })[];
}

export interface QualifierRow {
  playerId: string;
  name: string;
  fromGameId: string;
  fromGameName: string;
  placement: number;
}

export interface QualifierResult {
  added: QualifierRow[];
  already: QualifierRow[];
  /** Taken out by staff earlier; they stay out. */
  removed: QualifierRow[];
  /** Qualified, but the game had no room left. */
  full: QualifierRow[];
  game?: GameView;
}

export const listGameSeasons = (t: string, opts: { siteId?: string; includeArchived?: boolean } = {}) => {
  const qs = new URLSearchParams();
  if (opts.siteId) qs.set("siteId", opts.siteId);
  if (opts.includeArchived) qs.set("includeArchived", "true");
  const tail = qs.toString();
  return request<GameSeason[]>(`${tn}/seasons${tail ? `?${tail}` : ""}`, {}, t);
};
export const createGameSeason = (t: string, input: SeasonInput) =>
  request<GameSeason>(`${tn}/seasons`, jsonBody("POST", input), t);
export const updateGameSeason = (
  t: string,
  id: string,
  input: Partial<Omit<SeasonInput, "siteId">> & { archived?: boolean },
) => request<GameSeason>(`${tn}/seasons/${id}`, jsonBody("PATCH", input), t);
export const getSeasonLeaderboard = (t: string, id: string) =>
  request<SeasonLeaderboard>(`${tn}/seasons/${id}/leaderboard`, {}, t);
export const previewGameQualifiers = (t: string, gameId: string) =>
  request<QualifierResult>(`${tn}/${gameId}/qualifiers`, {}, t);
export const fillGameQualifiers = (t: string, gameId: string) =>
  request<QualifierResult>(`${tn}/${gameId}/qualifiers`, { method: "POST" }, t);

// ---- Game templates. Mirrors the web client. ----

export interface GameTemplateDefaults {
  namePattern?: string;
  maxPlayers?: number;
  durationMinutes?: number;
  registrationOpensHoursBefore?: number;
  registrationClosesMinutesBefore?: number;
  locationIds?: string[];
}

export interface GameAnnouncementDefaults {
  title?: string;
  body?: string;
  channels?: string[];
  reminders?: string[];
}

export interface GameTemplate {
  id: string;
  gameType: string;
  name: string;
  description: string;
  config: GameConfig;
  defaults: GameTemplateDefaults;
  announcementDefaults: GameAnnouncementDefaults;
  builtin: boolean;
  siteId: string | null;
  archived: boolean;
  createdBy: string | null;
  updatedAt: string | null;
}

export interface GameTemplateInput {
  gameType: string;
  name: string;
  description?: string;
  config: Record<string, unknown>;
  defaults: GameTemplateDefaults;
  announcementDefaults: GameAnnouncementDefaults;
  siteId?: string | null;
}

export const listGameTemplates = (
  t: string,
  opts: { q?: string; scope?: "all" | "builtin" | "mine"; includeArchived?: boolean } = {},
) => {
  const qs = new URLSearchParams();
  if (opts.q) qs.set("q", opts.q);
  if (opts.scope) qs.set("scope", opts.scope);
  if (opts.includeArchived) qs.set("includeArchived", "true");
  const tail = qs.toString();
  return request<GameTemplate[]>(`${tn}/templates${tail ? `?${tail}` : ""}`, {}, t);
};
export const getGameTemplate = (t: string, id: string) =>
  request<GameTemplate>(`${tn}/templates/${encodeURIComponent(id)}`, {}, t);
export const createGameTemplate = (t: string, input: GameTemplateInput) =>
  request<GameTemplate>(`${tn}/templates`, jsonBody("POST", input), t);
export const updateGameTemplate = (
  t: string,
  id: string,
  input: Partial<Omit<GameTemplateInput, "gameType" | "siteId">> & { archived?: boolean },
) => request<GameTemplate>(`${tn}/templates/${id}`, jsonBody("PATCH", input), t);
export const deleteGameTemplate = (t: string, id: string) =>
  request<{ ok: boolean }>(`${tn}/templates/${id}`, { method: "DELETE" }, t);
export const duplicateGameTemplate = (t: string, id: string, name?: string, siteId?: string | null) =>
  request<GameTemplate>(`${tn}/templates/${id}/duplicate`, jsonBody("POST", { name, siteId }), t);
export const saveGameAsTemplate = (
  t: string,
  gameId: string,
  input: { name: string; description?: string; siteOnly: boolean },
) => request<GameTemplate>(`${tn}/${gameId}/save-as-template`, jsonBody("POST", input), t);

export const addGameFrame = (
  t: string,
  id: string,
  round: number,
  position: number,
  side: "a" | "b",
  confirm = false,
) => request<GameView>(`${tn}/${id}/matches/frame`, jsonBody("PUT", { round, position, side, confirm }), t);
export const undoGameFrame = (t: string, id: string, round: number, position: number, confirm = false) =>
  request<GameView>(`${tn}/${id}/matches/frame/undo`, jsonBody("POST", { round, position, confirm }), t);
export const updateGame = (t: string, id: string, input: GameEditInput) =>
  request<GameView>(`${tn}/${id}`, jsonBody("PATCH", input), t);
export const getGameEditWindow = (t: string) =>
  request<{ minutes: number; options: number[] }>(`${tn}/edit-window`, {}, t);
export const setGameEditWindow = (t: string, minutes: number) =>
  request<{ minutes: number; options: number[] }>(`${tn}/edit-window`, jsonBody("PUT", { minutes }), t);
export const setGameRegistration = (t: string, id: string, open: boolean) =>
  request<GameView>(`${tn}/${id}/registration/${open ? "open" : "close"}`, { method: "POST" }, t);
export const startGame = (t: string, id: string) =>
  request<GameView>(`${tn}/${id}/start`, { method: "POST" }, t);
export const cancelGame = (t: string, id: string) =>
  request<GameView>(`${tn}/${id}/cancel`, { method: "POST" }, t);
export const removeGameEntrant = (t: string, id: string, playerId: string) =>
  request<GameView>(`${tn}/${id}/entrants/${playerId}`, { method: "DELETE" }, t);
export const setGameWinner = (
  t: string,
  id: string,
  round: number,
  position: number,
  winnerId: string,
  confirm = false,
) =>
  request<GameView>(
    `${tn}/${id}/matches/winner`,
    jsonBody("PUT", { round, position, winnerId, confirm }),
    t,
  );
export const showGameVersus = (t: string, id: string, round: number, position: number) =>
  request<GameView>(`${tn}/${id}/versus`, jsonBody("POST", { round, position }), t);
export const hideGameVersus = (t: string, id: string) =>
  request<GameView>(`${tn}/${id}/versus`, { method: "DELETE" }, t);
export const setGamePredictions = (t: string, id: string, input: { enabled: boolean; closeMinutes: number }) =>
  request<GameView>(`${tn}/${id}/predictions`, jsonBody("PUT", input), t);
export const getGameLeaderboard = (t: string, period: string) =>
  request<{ period: string; entries: GameLeaderboardEntry[] }>(
    `${tn}/leaderboard?period=${period}`,
    {},
    t,
  );

/** The organisation's default banner for its game pages (null means the theme colours). */
export const getGameBanner = (t: string) => request<{ banner: BannerConfig | null }>(`${tn}/banner`, {}, t);
export const setGameBanner = (t: string, banner: BannerConfig | null) =>
  request<{ banner: BannerConfig | null }>(`${tn}/banner`, jsonBody("PUT", { banner }), t);

/** A house rule: a short title, a kind and a picture, shown to players and printable as a sign. */
export interface HouseRule {
  id: string;
  text: string;
  detail: string;
  kind: "prohibit" | "allow" | "note";
  icon: string;
  show: boolean;
}
export const getHouseRules = (t: string) => request<{ rules: HouseRule[] }>(`${tn}/rules`, {}, t);
export const setHouseRules = (t: string, rules: HouseRule[]) =>
  request<{ rules: HouseRule[] }>(`${tn}/rules`, jsonBody("PUT", { rules }), t);

// ---- Platform console: sign-in analytics (GET /platform/logins/*) ----
export type LoginTotals = {
  logins: number;
  failures: number;
  successRate: number | null;
  lockouts: number;
  resets: number;
};
export type LoginOverview = {
  days: number;
  retentionDays: number;
  kpis: LoginTotals & {
    uniqueUsers: number;
    dau: number;
    wau: number;
    mau: number;
    previous: LoginTotals;
  };
  series: { day: string; logins: number; failures: number; lockouts: number; resets: number; active: number }[];
};
export type LoginCoverage = { days: number; effectiveDays: number; retentionDays: number };
export type LoginSecurity = LoginCoverage & {
  topIps: {
    ip: string;
    country: string | null;
    attempts: number;
    failures: number;
    successes: number;
    targets: number;
    lastSeen: string | null;
    suspicious: boolean;
  }[];
  suspiciousIps: number;
  failureReasons: { reason: string; count: number }[];
  unknownEmail: { attempts: number; distinctTargets: number };
  lockouts: number;
  lockedRejected: number;
  resets: { requested: number; completed: number; otpFailed: number };
  refreshReuse: {
    count: number;
    recent: { at: string; userId: string | null; name: string | null; ip: string | null; country: string | null; tenantName: string | null }[];
  };
  atRiskAccounts: {
    userId: string;
    name: string;
    email: string;
    failedCount: number;
    lockedAt: string | null;
    tenantId: string;
    tenantName: string;
  }[];
};
export type LoginCount = { label: string; count: number };
export type LoginDevices = LoginCoverage & {
  browsers: LoginCount[];
  os: LoginCount[];
  deviceClass: LoginCount[];
  client: LoginCount[];
  heatmap: number[][];
};
export type LoginGeo = LoginCoverage & {
  available: boolean;
  countries: { code: string; logins: number; failures: number }[];
  cities: { country: string; city: string; count: number }[];
  unlocated: number;
};
export type LoginSessions = LoginCoverage & {
  active: number;
  activeByRole: { role: string; count: number }[];
  recent: {
    since: string;
    ip: string | null;
    name: string;
    role: string;
    tenantName: string;
    browser: string;
    os: string;
    client: string;
  }[];
  length: { buckets: { label: string; count: number }[]; signedOut: number; neverSignedOut: number };
};
export type LoginEventRow = {
  id: string;
  at: string;
  event: string;
  reason: string | null;
  userId: string | null;
  name: string | null;
  email: string | null;
  role: string | null;
  tenantId: string | null;
  tenantName: string | null;
  ip: string | null;
  country: string | null;
  city: string | null;
  browser: string | null;
  os: string | null;
  deviceClass: string | null;
  client: string | null;
  method: string;
};
export type LoginEventsPage = LoginCoverage & {
  page: number;
  pageSize: number;
  total: number;
  items: LoginEventRow[];
};
export type LoginSettings = {
  retentionDays: number;
  options: number[];
  geoAvailable: boolean;
  rawEvents: number;
  oldestEvent: string | null;
};
export type LoginEventsQuery = NotificationStatsQuery & {
  event?: string;
  reason?: string;
  ip?: string;
  q?: string;
  page?: number;
  pageSize?: number;
};
const loginQuery = (q: LoginEventsQuery | NotificationStatsQuery) =>
  notificationQuery(q, {
    event: (q as LoginEventsQuery).event,
    reason: (q as LoginEventsQuery).reason,
    ip: (q as LoginEventsQuery).ip,
    q: (q as LoginEventsQuery).q,
    page: (q as LoginEventsQuery).page,
    pageSize: (q as LoginEventsQuery).pageSize,
  });
export const getPlatformLoginOverview = (t: string, q: NotificationStatsQuery) =>
  request<LoginOverview>(`/platform/logins/overview?${notificationQuery(q)}`, {}, t);
export const getPlatformLoginSecurity = (t: string, q: NotificationStatsQuery) =>
  request<LoginSecurity>(`/platform/logins/security?${notificationQuery(q)}`, {}, t);
export const getPlatformLoginDevices = (t: string, q: NotificationStatsQuery) =>
  request<LoginDevices>(`/platform/logins/devices?${notificationQuery(q)}`, {}, t);
export const getPlatformLoginGeo = (t: string, q: NotificationStatsQuery) =>
  request<LoginGeo>(`/platform/logins/geo?${notificationQuery(q)}`, {}, t);
export const getPlatformLoginSessions = (t: string, q: NotificationStatsQuery) =>
  request<LoginSessions>(`/platform/logins/sessions?${notificationQuery(q)}`, {}, t);
export const listPlatformLoginEvents = (t: string, q: LoginEventsQuery) =>
  request<LoginEventsPage>(`/platform/logins/events?${loginQuery(q)}`, {}, t);
/** Downloads the sign-in events as a CSV into the cache and returns its file path, ready to share. */
export async function exportPlatformLoginEventsCsv(accessToken: string, q: LoginEventsQuery): Promise<string> {
  const FileSystem = await import("expo-file-system/legacy");
  const target = `${FileSystem.cacheDirectory}sign-in-events.csv`;
  const token = await ensureFreshAccessToken(accessToken);
  const result = await FileSystem.downloadAsync(
    `${API_BASE_URL}/platform/logins/events/export?${loginQuery({ ...q, page: undefined, pageSize: undefined })}`,
    target,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(target, { idempotent: true });
    throw new Error(result.status === 401 ? "Your session expired. Sign in again." : "Could not export the events.");
  }
  return result.uri;
}
export const getPlatformLoginSettings = (t: string) =>
  request<LoginSettings>("/platform/logins/settings", {}, t);
export const savePlatformLoginSettings = (t: string, retentionDays: number) =>
  request<LoginSettings>(
    "/platform/logins/settings",
    { method: "PUT", body: JSON.stringify({ retentionDays }) },
    t,
  );

// ---- Label printing ----

const labelSiteQuery = (siteId: string | null) => (siteId ? `?siteId=${encodeURIComponent(siteId)}` : "");

export const listLabelTemplates = (token: string, siteId: string | null = null) =>
  request<LabelTemplate[]>(`/labels/templates${labelSiteQuery(siteId)}`, {}, token);

export const saveLabelTemplate = (token: string, input: LabelTemplateInput, id?: string) =>
  request<LabelTemplate>(
    id ? `/labels/templates/${encodeURIComponent(id)}` : "/labels/templates",
    { method: id ? "PUT" : "POST", body: JSON.stringify(input) },
    token,
  );

export const deleteLabelTemplate = (token: string, id: string) =>
  request<void>(`/labels/templates/${encodeURIComponent(id)}`, { method: "DELETE" }, token);

export const listLabelProducts = (token: string, siteId: string | null = null) =>
  request<LabelProduct[]>(`/labels/products${labelSiteQuery(siteId)}`, {}, token);

export const saveLabelProduct = (token: string, input: LabelProductInput, id?: string) =>
  request<LabelProduct>(
    id ? `/labels/products/${encodeURIComponent(id)}` : "/labels/products",
    { method: id ? "PUT" : "POST", body: JSON.stringify(input) },
    token,
  );

export const deleteLabelProduct = (token: string, id: string) =>
  request<void>(`/labels/products/${encodeURIComponent(id)}`, { method: "DELETE" }, token);

export const previewLabel = (token: string, draft: LabelDraft) =>
  request<LabelPreview>("/labels/preview", { method: "POST", body: JSON.stringify(draft) }, token);

export const printLabel = (token: string, input: LabelDraft & { copies: number; requestId: string }) =>
  request<LabelPrintResult>("/labels/prints", { method: "POST", body: JSON.stringify(input) }, token);

export const listLabelPrints = (token: string, search = "") =>
  request<LabelPrintRecord[]>(`/labels/prints?search=${encodeURIComponent(search)}`, {}, token);

export const getLabelPrint = (token: string, id: string) =>
  request<LabelPrintResult>(`/labels/prints/${encodeURIComponent(id)}`, {}, token);

// ---- Car wash ----

const carWashSiteQuery = (siteId: string | null) => (siteId ? `?siteId=${encodeURIComponent(siteId)}` : "");

export const getCarWashMe = (token: string) => request<CarWashMe>("/car-wash/me", {}, token);

export const getCarWashRoles = (token: string) => request<CarWashRoles>("/car-wash/roles", {}, token);

export const updateCarWashRoles = (token: string, roles: string[] | null) =>
  request<CarWashRoles>("/car-wash/roles", { method: "PUT", body: JSON.stringify({ roles }) }, token);

export const updateCarWashConfig = (token: string, config: Partial<CarWashConfig>) =>
  request<CarWashConfig>("/car-wash/config", { method: "PUT", body: JSON.stringify({ config }) }, token);

export const listCarWashBays = (token: string, siteId: string | null = null) =>
  request<CarWashBay[]>(`/car-wash/bays${carWashSiteQuery(siteId)}`, {}, token);

export const saveCarWashBay = (token: string, input: CarWashBayInput, id?: string) =>
  request<CarWashBay>(
    id ? `/car-wash/bays/${encodeURIComponent(id)}` : "/car-wash/bays",
    { method: id ? "PUT" : "POST", body: JSON.stringify(input) },
    token,
  );

export const deleteCarWashBay = (token: string, id: string) =>
  request<void>(`/car-wash/bays/${encodeURIComponent(id)}`, { method: "DELETE" }, token);

export const listCarWashPackages = (token: string, siteId: string | null = null) =>
  request<CarWashPackage[]>(`/car-wash/packages${carWashSiteQuery(siteId)}`, {}, token);

export const saveCarWashPackage = (token: string, input: CarWashPackageInput, id?: string) =>
  request<CarWashPackage>(
    id ? `/car-wash/packages/${encodeURIComponent(id)}` : "/car-wash/packages",
    { method: id ? "PUT" : "POST", body: JSON.stringify(input) },
    token,
  );

export const deleteCarWashPackage = (token: string, id: string) =>
  request<void>(`/car-wash/packages/${encodeURIComponent(id)}`, { method: "DELETE" }, token);

export const listCarWashJobs = (token: string, siteId: string | null, search = "", scope: "active" | "history" = "active") =>
  request<CarWashJob[]>(
    `/car-wash/jobs?${siteId ? `siteId=${encodeURIComponent(siteId)}&` : ""}search=${encodeURIComponent(search)}&scope=${scope}`,
    {},
    token,
  );

export const listCarWashDriveOffs = (token: string, siteId: string | null) =>
  request<CarWashJob[]>(`/car-wash/drive-offs${carWashSiteQuery(siteId)}`, {}, token);

export const createCarWashJob = (token: string, input: CarWashJobInput) =>
  request<CarWashJob>("/car-wash/jobs", { method: "POST", body: JSON.stringify(input) }, token);

export const setCarWashJobStatus = (token: string, id: string, status: string) =>
  request<CarWashJob>(
    `/car-wash/jobs/${encodeURIComponent(id)}/status`,
    { method: "PUT", body: JSON.stringify({ status }) },
    token,
  );

export const payCarWashJob = (token: string, id: string, method: PayMethod) =>
  request<CarWashJob>(
    `/car-wash/jobs/${encodeURIComponent(id)}/pay`,
    { method: "POST", body: JSON.stringify({ method }) },
    token,
  );

export const rateCarWashJob = (token: string, id: string, rating: number, comment = "") =>
  request<CarWashJob>(
    `/car-wash/jobs/${encodeURIComponent(id)}/rating`,
    { method: "POST", body: JSON.stringify({ rating, comment }) },
    token,
  );

export const listCarWashTemplates = (token: string) =>
  request<CarWashTemplate[]>("/car-wash/templates", {}, token);

export const applyCarWashTemplates = (token: string, siteId: string, keys: string[]) =>
  request<{ added: string[]; skipped: string[] }>(
    "/car-wash/templates/apply",
    { method: "POST", body: JSON.stringify({ siteId, keys }) },
    token,
  );

export const decideCarWashExtra = (token: string, jobId: string, addonId: string, approve: boolean) =>
  request<CarWashJob>(
    `/car-wash/jobs/${encodeURIComponent(jobId)}/extras/${encodeURIComponent(addonId)}`,
    { method: "POST", body: JSON.stringify({ approve }) },
    token,
  );

export const getCarWashJob = (token: string, id: string) =>
  request<CarWashJobDetail>(`/car-wash/jobs/${encodeURIComponent(id)}`, {}, token);


// ---- Delivery ----
export const getDeliveryMe = (token: string) => request<DeliveryMe>("/delivery/me", {}, token);

export const getDeliveryRoles = (token: string) => request<DeliveryRoles>("/delivery/roles", {}, token);

export const updateDeliveryRoles = (token: string, roles: string[] | null) =>
  request<DeliveryRoles>("/delivery/roles", { method: "PUT", body: JSON.stringify({ roles }) }, token);

export const updateDeliveryConfig = (token: string, config: Partial<DeliveryConfig>) =>
  request<DeliveryConfig>("/delivery/config", { method: "PUT", body: JSON.stringify({ config }) }, token);

export const getSiteDeliverySettings = (token: string, siteId: string) =>
  request<SiteDeliverySettings>(`/delivery/sites/${encodeURIComponent(siteId)}/settings`, {}, token);

export const updateSiteDeliverySettings = (token: string, siteId: string, settings: Record<string, unknown>) =>
  request<SiteDeliverySettings>(
    `/delivery/sites/${encodeURIComponent(siteId)}/settings`,
    { method: "PUT", body: JSON.stringify({ settings }) },
    token,
  );

export const quoteDeliveryFee = (
  token: string,
  siteId: string,
  body: { distanceM?: number | null; basketCents?: number; dropoff?: { lat: number; lng: number } },
) =>
  request<DeliveryQuote>(`/delivery/sites/${encodeURIComponent(siteId)}/quote`, { method: "POST", body: JSON.stringify(body) }, token);

export const searchDeliveryAddresses = (token: string, q: string) =>
  request<AddressHit[]>(`/delivery/addresses/search?q=${encodeURIComponent(q)}`, {}, token);

export const reverseDeliveryAddress = (token: string, lat: number, lon: number) =>
  request<AddressHit | null>(`/delivery/addresses/reverse?lat=${lat}&lon=${lon}`, {}, token);

export const findSavedAddresses = (token: string, q: string) =>
  request<SavedAddressHit[]>(`/delivery/addresses/saved?q=${encodeURIComponent(q)}`, {}, token);

export const listDeliveryRiders = (token: string, siteId: string | null, q = "") =>
  request<DeliveryRider[]>(
    `/delivery/riders?${new URLSearchParams({ ...(siteId ? { siteId } : {}), ...(q ? { q } : {}) }).toString()}`,
    {},
    token,
  );

export const listDeliveries = (
  token: string,
  opts: { status?: string; mine?: boolean; q?: string; siteId?: string | null } = {},
) =>
  request<DeliveryList>(
    `/delivery/deliveries?${new URLSearchParams({
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.mine ? { mine: "true" } : {}),
      ...(opts.q ? { q: opts.q } : {}),
      ...(opts.siteId ? { siteId: opts.siteId } : {}),
    }).toString()}`,
    {},
    token,
  );

export const getDelivery = (token: string, id: string) =>
  request<Delivery>(`/delivery/deliveries/${encodeURIComponent(id)}`, {}, token);

export const createDelivery = (token: string, input: DeliveryInput) =>
  request<Delivery>("/delivery/deliveries", { method: "POST", body: JSON.stringify(input) }, token);

export const listStaffOrders = (token: string, opts: { siteId?: string | null; status?: string; q?: string } = {}) =>
  request<{ orders: StaffOrder[]; waiting: number }>(
    `/delivery/orders?${new URLSearchParams({
      ...(opts.siteId ? { siteId: opts.siteId } : {}),
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.q ? { q: opts.q } : {}),
    })}`,
    {},
    token,
  );

export const answerStaffOrder = (token: string, id: string, action: "accept" | "decline" | "cancel", body: { prepMinutes?: number; reason?: string } = {}) =>
  request<StaffOrder>(`/delivery/orders/${encodeURIComponent(id)}/${action}`, { method: "POST", body: JSON.stringify(body) }, token);

export const getSiteStatus = (token: string, siteId: string) =>
  request<{ siteId: string; out: SiteOut | null }>(`/delivery/sites/${encodeURIComponent(siteId)}/status`, {}, token);

export const markSiteBack = (token: string, siteId: string) =>
  request<{ siteId: string; out: SiteOut | null }>(`/delivery/sites/${encodeURIComponent(siteId)}/back`, { method: "POST" }, token);

export const listTempRiders = (token: string, q = "") =>
  request<TempRider[]>(`/delivery/temporary-riders?${new URLSearchParams(q ? { q } : {})}`, {}, token);

export const addTempRider = (
  token: string,
  body: { displayName: string; email: string; siteId: string; duration: string; until?: string; payPerTrip: boolean },
) => request<{ rider: TempRider; grant: StaffGrant }>("/delivery/temporary-riders", { method: "POST", body: JSON.stringify(body) }, token);

export const setTempAccess = (token: string, userId: string, duration: string, until?: string) =>
  request<TempRider>(
    `/delivery/temporary-riders/${encodeURIComponent(userId)}/access`,
    { method: "PUT", body: JSON.stringify({ duration, ...(until ? { until } : {}) }) },
    token,
  );

// ---- live location (slice 2e) ----

export const setLocationConsent = (token: string, granted: boolean) =>
  request<{ consented: boolean }>("/delivery/me/location-consent", { method: "PUT", body: JSON.stringify({ granted }) }, token);

export const setShareWhileAvailable = (token: string, on: boolean) =>
  request<{ shareWhileAvailable: boolean }>("/delivery/me/share-while-available", { method: "PUT", body: JSON.stringify({ on }) }, token);

export const sendLocation = (token: string, points: { lat: number; lng: number; accuracy?: number | null; at: string }[]) =>
  request<{ sharing: boolean; accepted: number; mode?: string }>("/delivery/location", { method: "POST", body: JSON.stringify({ points }) }, token);

export const stopSharingLocation = (token: string) => request<{ sharing: boolean }>("/delivery/location/stop", { method: "POST" }, token);

export const getRiderLocations = (token: string, siteId?: string | null) =>
  request<{ riders: RiderOnMap[]; map: MapConfig }>(`/delivery/locations?${new URLSearchParams(siteId ? { siteId } : {})}`, {}, token);

export const getTrail = (token: string, deliveryId: string) =>
  request<Trail>(`/delivery/deliveries/${encodeURIComponent(deliveryId)}/trail`, {}, token);

// ---- trips (slice 2d) ----

export const getRunSuggestions = (token: string, siteId?: string | null) =>
  request<RunSuggestion[]>(`/delivery/runs/suggestions?${new URLSearchParams(siteId ? { siteId } : {})}`, {}, token);

export const createRun = (token: string, deliveryIds: string[], riderId?: string | null) =>
  request<Trip>("/delivery/runs", { method: "POST", body: JSON.stringify({ deliveryIds, riderId: riderId ?? null }) }, token);

export const getMyTrip = (token: string) => request<Trip | null>("/delivery/runs/mine", {}, token);

export const pickUpTrip = (token: string, id: string) =>
  request<Trip>(`/delivery/runs/${encodeURIComponent(id)}/pickup`, { method: "POST" }, token);

export const moveTripStop = (token: string, id: string, deliveryId: string, direction: "up" | "down") =>
  request<Trip>(`/delivery/runs/${encodeURIComponent(id)}/move`, { method: "POST", body: JSON.stringify({ deliveryId, direction }) }, token);

export const removeTripStop = (token: string, id: string, deliveryId: string) =>
  request<Trip>(`/delivery/runs/${encodeURIComponent(id)}/remove`, { method: "POST", body: JSON.stringify({ deliveryId }) }, token);

// ---- offers (slice 2c) ----

export const getMyOffers = (token: string) => request<RiderOffer[]>("/delivery/offers", {}, token);

export const answerOffer = (token: string, id: string, kind: "accept" | "decline", reason?: string) =>
  request<{ accepted?: boolean; declined?: boolean }>(
    `/delivery/offers/${encodeURIComponent(id)}/${kind}`,
    { method: "POST", body: JSON.stringify(kind === "decline" ? { reason: reason ?? null } : {}) },
    token,
  );

export const setDeliveryAvailable = (token: string, available: boolean) =>
  request<{ available: boolean }>("/delivery/me/available", { method: "PUT", body: JSON.stringify({ available }) }, token);

export const getJobOffers = (token: string, deliveryId: string) =>
  request<JobOffer[]>(`/delivery/deliveries/${encodeURIComponent(deliveryId)}/offers`, {}, token);

export const offerJobAgain = (token: string, deliveryId: string) =>
  request<{ offered: boolean }>(`/delivery/deliveries/${encodeURIComponent(deliveryId)}/offer-again`, { method: "POST" }, token);

// ---- ratings and issues (the vendor's side; the customer pages are web only) ----

export const listStaffIssues = (token: string, opts: { status?: string; q?: string; siteId?: string | null }) =>
  request<StaffIssue[]>(
    `/delivery/feedback/issues?${new URLSearchParams({
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.q ? { q: opts.q } : {}),
      ...(opts.siteId ? { siteId: opts.siteId } : {}),
    })}`,
    {},
    token,
  );

export const resolveIssue = (token: string, id: string, body: { resolution: string; responsible: string }) =>
  request<FeedbackIssue>(`/delivery/feedback/issues/${encodeURIComponent(id)}/resolve`, { method: "POST", body: JSON.stringify(body) }, token);

export const reopenIssue = (token: string, id: string) =>
  request<FeedbackIssue>(`/delivery/feedback/issues/${encodeURIComponent(id)}/reopen`, { method: "POST" }, token);

export const getFeedbackSummary = (token: string, siteId?: string | null) =>
  request<FeedbackSummary>(`/delivery/feedback/summary?${new URLSearchParams(siteId ? { siteId } : {})}`, {}, token);

export const listStaffRatings = (token: string, opts: { q?: string; siteId?: string | null }) =>
  request<StaffRating[]>(
    `/delivery/feedback/ratings?${new URLSearchParams({
      ...(opts.q ? { q: opts.q } : {}),
      ...(opts.siteId ? { siteId: opts.siteId } : {}),
    })}`,
    {},
    token,
  );

export const getMyEarnings = (token: string) => request<Earnings>("/delivery/me/earnings", {}, token);

export const getSettleSummary = (token: string, q = "") =>
  request<SettleRow[]>(`/delivery/settlements/summary?${new URLSearchParams(q ? { q } : {})}`, {}, token);

export const getSettleHistory = (token: string, q = "") =>
  request<Settlement[]>(`/delivery/settlements?${new URLSearchParams(q ? { q } : {})}`, {}, token);

export const settleRider = (token: string, body: { riderId: string; handedInCents: number; note?: string; requestId: string }) =>
  request<Settlement>("/delivery/settlements", { method: "POST", body: JSON.stringify(body) }, token);

export const getPickupCheck = (token: string, id: string) =>
  request<PickupCheck>(`/delivery/deliveries/${encodeURIComponent(id)}/pickup-check`, {}, token);

export const setDeliveryRiding = (token: string, on: boolean) =>
  request<{ canRide: boolean; ridingNow: boolean }>("/delivery/me/riding", { method: "PUT", body: JSON.stringify({ on }) }, token);

export const listDeliveryManagers = (token: string, q = "") =>
  request<DeliveryManager[]>(`/delivery/managers?${new URLSearchParams(q ? { q } : {})}`, {}, token);

export const setDeliveryCanRide = (token: string, userId: string, on: boolean) =>
  request<{ userId: string; canRide: boolean }>(
    `/delivery/riders/${encodeURIComponent(userId)}/can-ride`,
    { method: "PUT", body: JSON.stringify({ on }) },
    token,
  );

export const assignDelivery = (token: string, id: string, riderId: string | null, reason?: string) =>
  request<Delivery>(
    `/delivery/deliveries/${encodeURIComponent(id)}/assign`,
    { method: "POST", body: JSON.stringify({ riderId, ...(reason ? { reason } : {}) }) },
    token,
  );

export const setDeliveryStatus = (token: string, id: string, input: DeliveryStatusInput) =>
  request<Delivery>(
    `/delivery/deliveries/${encodeURIComponent(id)}/status`,
    { method: "POST", body: JSON.stringify(input) },
    token,
  );

// Table reservations (the guest booking page is web only, like the other guest pages).
export const listReservations = (token: string, siteId: string, date: string, q: string) =>
  request<ReservationDay>(
    `/reservations?siteId=${encodeURIComponent(siteId)}&date=${date}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
    {},
    token,
  );

export const addReservation = (token: string, payload: NewStaffReservation) =>
  request<Reservation>("/reservations", { method: "POST", body: JSON.stringify(payload) }, token);

export const actOnReservation = (token: string, id: string, action: ReservationAction, reason: string) =>
  request<Reservation>(
    `/reservations/${encodeURIComponent(id)}/action`,
    { method: "POST", body: JSON.stringify({ action, reason }) },
    token,
  );

export const actOnPreorder = (token: string, id: string, action: PreorderAction, method: string) =>
  request<Reservation>(
    `/reservations/${encodeURIComponent(id)}/preorder/action`,
    { method: "POST", body: JSON.stringify({ action, method }) },
    token,
  );

export const listReservationRequests = (token: string, siteId: string) =>
  request<{ items: Reservation[] }>(`/reservations/requests?siteId=${encodeURIComponent(siteId)}`, {}, token);

export const getVenueSpaces = (token: string, siteId: string) =>
  request<{ spaces: VenueSpace[] }>(`/reservations/venue/spaces?siteId=${encodeURIComponent(siteId)}`, {}, token);

export const addVenueBooking = (token: string, payload: VenueFields & { siteId: string; confirmed: boolean }) =>
  request<Reservation>("/reservations/venue", { method: "POST", body: JSON.stringify(payload) }, token);

export const quoteReservation = (token: string, id: string, quote: VenueQuote) =>
  request<Reservation>(
    `/reservations/${encodeURIComponent(id)}/quote`,
    { method: "POST", body: JSON.stringify(quote) },
    token,
  );

export const recordReservationDeposit = (token: string, id: string, method: string) =>
  request<Reservation>(
    `/reservations/${encodeURIComponent(id)}/deposit`,
    { method: "POST", body: JSON.stringify({ method }) },
    token,
  );

export const moveReservation = (token: string, id: string, tableIds: string[]) =>
  request<Reservation>(
    `/reservations/${encodeURIComponent(id)}/tables`,
    { method: "PUT", body: JSON.stringify({ tableIds }) },
    token,
  );

export const getReservationTables = (
  token: string,
  query: { siteId: string; date: string; time: string; party: number; ignore?: string },
) =>
  request<{ tables: ReservationFreeTable[] }>(
    `/reservations/tables?siteId=${encodeURIComponent(query.siteId)}&date=${query.date}&time=${encodeURIComponent(query.time)}&party=${query.party}${query.ignore ? `&ignore=${encodeURIComponent(query.ignore)}` : ""}`,
    {},
    token,
  );

export const getReservationSettings = (token: string, siteId: string) =>
  request<ReservationSettings>(`/reservations/settings/${encodeURIComponent(siteId)}`, {}, token);

export const saveReservationSettings = (
  token: string,
  siteId: string,
  payload: {
    onlineEnabled: boolean;
    config: ReservationConfig;
    tables: { id: string; bookable: boolean; capacity: number | null; minParty: number }[];
  },
) =>
  request<ReservationSettings>(
    `/reservations/settings/${encodeURIComponent(siteId)}`,
    { method: "PUT", body: JSON.stringify(payload) },
    token,
  );

export const getReservationFloor = (token: string, siteId: string, date: string, time: string) =>
  request<ReservationFloor>(
    `/reservations/floor?siteId=${encodeURIComponent(siteId)}&date=${date}&time=${encodeURIComponent(time)}`,
    {},
    token,
  );

export const getMyBookingLinks = (token: string) => request<MyBookingLinks>("/reservations/my-link", {}, token);

/** The QR for a person's own booking link. Fetched as text, since an Image cannot send the token. */
export async function getMyBookingQrSvg(token: string, siteId: string): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/reservations/my-link/qr.svg?siteId=${encodeURIComponent(siteId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) await throwForStatus(response);
  return response.text();
}

export const getReferralReport = (token: string, siteId: string, from: string, to: string) =>
  request<ReferralReport>(
    `/reservations/referrals?siteId=${encodeURIComponent(siteId)}&from=${from}&to=${to}`,
    {},
    token,
  );

export const strikeReferral = (token: string, id: string, reason: string) =>
  request<{ id: string; struck: boolean }>(
    `/reservations/${encodeURIComponent(id)}/strike`,
    { method: "POST", body: JSON.stringify({ reason }) },
    token,
  );

export const listWaitlist = (token: string, siteId: string) =>
  request<{ items: WaitlistEntry[] }>(`/reservations/waitlist?siteId=${encodeURIComponent(siteId)}`, {}, token);

export const removeFromWaitlist = (token: string, id: string) =>
  request<{ id: string }>(`/reservations/waitlist/${encodeURIComponent(id)}/remove`, { method: "POST" }, token);

export const getGuestHistory = (token: string, id: string) =>
  request<GuestHistory>(`/reservations/${encodeURIComponent(id)}/history`, {}, token);

export const eraseReservationGuest = (token: string, id: string) =>
  request<{ erased: number; upcoming: number }>(
    `/reservations/${encodeURIComponent(id)}/erase`,
    { method: "POST" },
    token,
  );

export const getReservationAnalytics = (token: string, siteId: string, from: string, to: string) =>
  request<ReservationAnalytics>(
    `/reservations/analytics?siteId=${encodeURIComponent(siteId)}&from=${from}&to=${to}`,
    {},
    token,
  );

/** The printable poster with the booking QR code, as SVG text. */
export async function getBookingPosterSvg(token: string, siteId: string): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/reservations/settings/${encodeURIComponent(siteId)}/poster.svg`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) await throwForStatus(response);
  return response.text();
}

export const getReservationCalendar = (token: string, siteId: string, from: string, to: string) =>
  request<ReservationCalendar>(
    `/reservations/calendar?siteId=${encodeURIComponent(siteId)}&from=${from}&to=${to}`,
    {},
    token,
  );

// ---- Platform: QR code analytics ----

export type QrMeta = {
  days: number;
  /** The first day anything was recorded; nothing is known before it. */
  trackingSince: string | null;
  retentionDays: number;
  /** True when part of the range comes from daily counts, so unique scanners cover less than the range. */
  approximate: boolean;
};
export type QrPage<T> = QrMeta & { page: number; pageSize: number; total: number; items: T[] };
export type QrCount = { label: string; count: number };
export type QrDay = { day: string; scans: number; linkOpens?: number; refused?: number };
export type QrOverview = QrMeta & {
  scans: number;
  previousScans: number;
  change: number | null;
  perDay: number;
  uniqueScanners: number;
  linkOpens: number;
  refused: number;
  successRate: number | null;
  activeCodes: number;
  activeOrganisations: number;
  activeSites: number;
  trend: QrDay[];
  topKinds: { kind: string; scans: number }[];
};
export type QrRankRow = {
  tenantId: string;
  organisation: string;
  event: boolean;
  siteId?: string;
  site?: string;
  scans: number;
  previousScans: number;
  change: number | null;
  perDay: number;
  uniqueScanners: number;
  linkOpens: number;
  refused: number;
  codes: number;
  activeCodes: number;
  perActiveCode: number | null;
  topKind: string | null;
  lastScan: string | null;
};
export type QrCategoryRow = {
  kind: string;
  scans: number;
  share: number | null;
  previousScans: number;
  change: number | null;
  perDay: number;
  uniqueScanners: number;
  guests: number;
  staff: number;
  customers: number;
  converted: number;
  conversionRate: number | null;
  refused: number;
  linkOpens: number;
};
export type QrCategories = QrMeta & {
  items: QrCategoryRow[];
  trend: { day: string; kind: string; scans: number }[];
};
export type QrCodeRow = {
  ref: string;
  kind: string;
  label: string;
  tenantId: string | null;
  organisation: string | null;
  siteId: string | null;
  site: string | null;
  scans: number;
  linkOpens: number;
  refused: number;
  uniqueScanners: number;
  lastScan: string;
  perDay: number;
};
export type QrScanRow = {
  id: string;
  at: string;
  kind: string;
  label: string;
  organisation: string | null;
  site: string | null;
  action: string;
  outcome: string;
  reason: string | null;
  actor: string;
  name: string | null;
  role: string | null;
  source: string;
  viaQr: boolean;
  offline: boolean;
  country: string | null;
  city: string | null;
  browser: string | null;
  os: string | null;
  deviceClass: string | null;
};
export type QrCodeDetail = QrMeta & {
  trend: QrDay[];
  uniqueScanners: number;
  outcomes: QrCount[];
  actions: QrCount[];
  actors: QrCount[];
  devices: QrCount[];
  recent: QrScanRow[];
};
export type QrCoverageItem = {
  ref: string;
  kind: string;
  label: string;
  organisation: string | null;
  site: string | null;
  status: "never" | "quiet";
  lastScan: string | null;
};
export type QrCoverage = QrPage<QrCoverageItem> & {
  quietAfterDays: number;
  kinds: { kind: string; issued: number; scanned: number; never: number; quiet: number; coverage: number | null }[];
};
export type QrTimes = QrMeta & {
  heatmap: number[][];
  byHour: number[];
  byWeekday: number[];
  peakHour: number | null;
  peakWeekday: number | null;
};
export type QrFailures = QrMeta & {
  total: number;
  reasons: QrCount[];
  organisations: QrCount[];
  sites: QrCount[];
  codes: (QrCount & { kind: string; organisation: string | null })[];
};
export type QrAudience = QrMeta & {
  geoAvailable: boolean;
  total: number;
  uniqueScanners: number;
  newScanners: number;
  returningScanners: number;
  offline: number;
  offlineShare: number | null;
  actors: QrCount[];
  sources: QrCount[];
  devices: QrCount[];
  systems: QrCount[];
  browsers: QrCount[];
  countries: QrCount[];
  cities: QrCount[];
};
export type QrSettings = {
  retentionDays: number;
  options: number[];
  geoAvailable: boolean;
  rawEvents: number;
  oldestEvent: string | null;
};
export type QrQuery = {
  days: number;
  tenantId?: string;
  siteId?: string;
  kind?: string;
  q?: string;
  status?: string;
  outcome?: string;
  page?: number;
  pageSize?: number;
};
const qrQuery = (q: QrQuery) =>
  new URLSearchParams(
    Object.entries(q)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => [k, String(v)]),
  ).toString();
const qrGet = <T>(t: string, path: string, q: QrQuery) =>
  request<T>(`/platform/qr/${path}?${qrQuery(q)}`, {}, t);
export const getPlatformQrOverview = (t: string, q: QrQuery) => qrGet<QrOverview>(t, "overview", q);
export const getPlatformQrOrganisations = (t: string, q: QrQuery) =>
  qrGet<QrPage<QrRankRow>>(t, "organisations", q);
export const getPlatformQrSites = (t: string, q: QrQuery) => qrGet<QrPage<QrRankRow>>(t, "sites", q);
export const getPlatformQrCategories = (t: string, q: QrQuery) =>
  qrGet<QrCategories>(t, "categories", q);
export const getPlatformQrCodes = (t: string, q: QrQuery) => qrGet<QrPage<QrCodeRow>>(t, "codes", q);
export const getPlatformQrCode = (t: string, kind: string, ref: string, q: QrQuery) =>
  qrGet<QrCodeDetail>(t, `codes/${encodeURIComponent(kind)}/${encodeURIComponent(ref)}`, q);
export const getPlatformQrCoverage = (t: string, q: QrQuery) => qrGet<QrCoverage>(t, "coverage", q);
export const getPlatformQrTimes = (t: string, q: QrQuery) => qrGet<QrTimes>(t, "times", q);
export const getPlatformQrFailures = (t: string, q: QrQuery) => qrGet<QrFailures>(t, "failures", q);
export const getPlatformQrAudience = (t: string, q: QrQuery) => qrGet<QrAudience>(t, "audience", q);
export const getPlatformQrEvents = (t: string, q: QrQuery) =>
  qrGet<QrPage<QrScanRow>>(t, "events", q);
/** A whole list, for the exports. */
export const getPlatformQrExport = <T>(t: string, table: string, q: QrQuery) =>
  qrGet<QrPage<T>>(t, `export/${table}`, { ...q, page: undefined, pageSize: undefined });
export const getPlatformQrSettings = (t: string) => request<QrSettings>("/platform/qr/settings", {}, t);
export const savePlatformQrSettings = (t: string, retentionDays: number) =>
  request<QrSettings>(
    "/platform/qr/settings",
    { method: "PUT", body: JSON.stringify({ retentionDays }) },
    t,
  );
