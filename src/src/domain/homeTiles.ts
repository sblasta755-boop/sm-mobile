// What the home screen offers beyond today's tasks, as plain data.
//
// Every feature used to add its own full-width card to the home screen, which pushed the day's
// tasks off the first screen. New features add ONE entry to homeTiles() instead, and the screen
// draws them as a grid of tiles. Kept free of React so the rules can be tested on their own.

export type HomeTileKey =
  | "rounds"
  | "corrective"
  | "stock"
  | "incident"
  | "schedule"
  | "leave"
  | "noticeboard"
  | "maintenance"
  | "verification"
  | "labels"
  | "booking-link"
  | "car-wash"
  | "delivery"
  | "events"
  | "progress"
  | "games";

export type HomeTileAction = { kind: "route"; path: string };

export interface HomeTile {
  key: HomeTileKey;
  label: string;
  /** An Ionicons name. */
  icon: string;
  action: HomeTileAction;
  hint?: string;
  /** A count shown on the tile when something needs attention. */
  badge?: number;
}

export interface HomeTileInput {
  hourlyCompliance: boolean;
  /** Rounds this person can claim right now. */
  roundsToClaim: number;
  correctiveActions: boolean;
  /** Open corrective actions assigned to this person, first one's id when there is exactly one. */
  openCorrective: { count: number; onlyId?: string };
  stock: boolean;
  incidents: boolean;
  hasQr: boolean;
  schedule: boolean;
  /** The Leave module is on. */
  leave?: boolean;
  /** The Noticeboard module is on. */
  noticeboard?: boolean;
  /** Notices addressed to this person that they have not opened. */
  noticesUnread?: number;
  /** The Maintenance module is on: report a fault, follow it through. */
  maintenance?: boolean;
  /** Deposits and invoices waiting to be paid; only people who pay for maintenance ever get a number. */
  maintenancePayments?: number;
  /** The Order verification module is on: run a photo and scan check on an order. */
  verification?: boolean;
  /** The Label printing module is on. */
  labels?: boolean;
  /** The Reservations module is on, so this person has a booking link to share. */
  bookingLink?: boolean;
  /** The Car wash module is on and this person runs it. */
  carWash?: boolean;
  /** The Delivery module is on and this person rides. */
  delivery?: boolean;
  /** The Events module is on. */
  events?: boolean;
  /** Gamification is on for this person. */
  progress: boolean;
  /** The Games module is on: see games and the leaderboard, run them where allowed. */
  games?: boolean;
}

/** The tiles for the bottom of a staff home screen, in the order they are drawn. */
export function homeTiles(input: HomeTileInput): HomeTile[] {
  const tiles: HomeTile[] = [];
  if (input.hourlyCompliance) {
    tiles.push({
      key: "rounds",
      label: "Hourly rounds",
      icon: "shield-checkmark-outline",
      action: { kind: "route", path: "/hourly-compliance" },
      hint:
        input.roundsToClaim > 0
          ? `${input.roundsToClaim} to claim`
          : "My checklist",
      badge: input.roundsToClaim > 0 ? input.roundsToClaim : undefined,
    });
  }
  if (input.correctiveActions && input.openCorrective.count > 0) {
    const { count, onlyId } = input.openCorrective;
    tiles.push({
      key: "corrective",
      label: "Corrective actions",
      icon: "alert-circle-outline",
      action: {
        kind: "route",
        path:
          count === 1 && onlyId
            ? `/corrective-actions/${onlyId}`
            : "/corrective-actions",
      },
      hint: `${count} open`,
      badge: count,
    });
  }
  if (input.stock) {
    tiles.push({
      key: "stock",
      label: "Stock",
      icon: "cube-outline",
      action: { kind: "route", path: "/stock" },
      hint: "Issue, waste, restock",
    });
  }
  if (input.incidents) {
    tiles.push({
      key: "incident",
      label: "Report incident",
      icon: "warning-outline",
      action: { kind: "route", path: input.hasQr ? "/scan" : "/incidents/new" },
    });
  }
  if (input.schedule) {
    tiles.push({
      key: "schedule",
      label: "My schedule",
      icon: "calendar-outline",
      action: { kind: "route", path: "/schedule" },
    });
  }
  if (input.noticeboard) {
    const unread = input.noticesUnread ?? 0;
    tiles.push({
      key: "noticeboard",
      label: "Noticeboard",
      icon: "megaphone-outline",
      action: { kind: "route", path: "/noticeboard" },
      hint: unread > 0 ? `${unread} new` : "What to know",
      badge: unread > 0 ? unread : undefined,
    });
  }
  if (input.leave) {
    tiles.push({
      key: "leave",
      label: "Leave",
      icon: "airplane-outline",
      action: { kind: "route", path: "/leave" },
      hint: "Ask for time off",
    });
  }
  if (input.maintenance) {
    tiles.push({
      key: "maintenance",
      label: "Maintenance",
      icon: "construct-outline",
      action: { kind: "route", path: "/maintenance" },
      hint:
        (input.maintenancePayments ?? 0) > 0
          ? `${input.maintenancePayments} to pay`
          : "Report a fault",
      badge:
        (input.maintenancePayments ?? 0) > 0
          ? input.maintenancePayments
          : undefined,
    });
  }
  if (input.verification) {
    tiles.push({
      key: "verification",
      label: "Verify an order",
      icon: "scan-outline",
      action: { kind: "route", path: "/verification" },
      hint: "Photos and scans",
    });
  }
  if (input.labels) {
    tiles.push({
      key: "labels",
      label: "Print labels",
      icon: "pricetag-outline",
      action: { kind: "route", path: "/labels" },
      hint: "Prep and use-by",
    });
  }
  if (input.bookingLink) {
    tiles.push({
      key: "booking-link",
      label: "My booking link",
      icon: "share-social-outline",
      action: { kind: "route", path: "/booking-link" },
      hint: "Share and earn",
    });
  }
  if (input.carWash) {
    tiles.push({
      key: "car-wash",
      label: "Car wash",
      icon: "car-outline",
      action: { kind: "route", path: "/car-wash" },
      hint: "Jobs and payment",
    });
  }
  if (input.delivery) {
    tiles.push({
      key: "delivery",
      label: "Deliveries",
      icon: "bicycle-outline",
      action: { kind: "route", path: "/delivery" },
      hint: "Your jobs",
    });
  }
  if (input.events) {
    tiles.push({
      key: "events",
      label: "Events",
      icon: "flag-outline",
      action: { kind: "route", path: "/events" },
      hint: "Where and when",
    });
  }
  if (input.progress) {
    tiles.push({
      key: "progress",
      label: "My progress",
      icon: "trophy-outline",
      action: { kind: "route", path: "/progress" },
    });
  }
  if (input.games) {
    tiles.push({
      key: "games",
      label: "Games",
      icon: "trophy-outline",
      action: { kind: "route", path: "/games" },
      hint: "Pool tables",
    });
  }
  return tiles;
}

export type TodayRowKey = "booking" | "points" | "tasks";

/** Which rows the Today card shows: the booking and points rows only when there is something to
 * say, and the task count always. */
export function todayRows(input: {
  hasBooking: boolean;
  hasPoints: boolean;
}): TodayRowKey[] {
  const rows: TodayRowKey[] = [];
  if (input.hasBooking) rows.push("booking");
  if (input.hasPoints) rows.push("points");
  rows.push("tasks");
  return rows;
}
