/** Words for the platform's QR analytics. The web console keeps the same list (lib/smartclean/qrInsights.ts). */
export const QR_KINDS: Record<string, string> = {
  site: "Site codes",
  room: "Rooms",
  zone: "Zones",
  table: "Tables",
  stock: "Stock points",
  property: "Property",
  wash_bay: "Car wash bays",
  wayfinding: "Wayfinding signs",
  asset: "Asset tags",
  game_table: "Game tables",
  game_watch: "Game screens",
  booking: "Booking pages",
  referral: "Staff booking links",
  staff_badge: "Staff badges",
  onboarding: "Sign-up codes",
  screen_link: "TV screen links",
  pos_pairing: "Till pairing",
  unrecognised: "Unrecognised codes",
};

const ACTIONS: Record<string, string> = {
  view: "Opened only",
  resolve: "Looked up",
  clock_in: "Clocked in",
  clock_out: "Clocked out",
  task_start: "Started a task",
  table_claim: "Claimed a table",
  journey_scan: "Wayfinding check-in",
  badge_check: "Badge checked",
  sign_up: "Signed up",
  pair_terminal: "Paired a till",
  validate: "Asset checked",
  report_sent: "Sent a report",
  order_placed: "Placed an order",
  waiter_called: "Asked for a waiter",
  car_found: "Found their car",
  booking_made: "Made a booking",
  joined: "Joined a game",
  approved: "Approved a screen",
};

const OTHER: Record<string, string> = {
  ok: "Successful",
  refused: "Refused",
  unknown: "Not recognised",
  guest: "Guest",
  staff: "Staff",
  customer: "Customer",
  guest_page: "Public page",
  staff_web: "Staff, web",
  staff_app: "Staff, phone app",
  desktop: "Desktop",
  mobile: "Phone",
  tablet: "Tablet",
  other: "Other",
};

export const qrKindLabel = (kind: string | null | undefined) =>
  kind ? (QR_KINDS[kind] ?? kind) : "-";
export const qrActionLabel = (action: string) => ACTIONS[action] ?? action;
/** Outcomes, people, sources and devices. */
export const qrWord = (value: string) => OTHER[value] ?? value;

export const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
