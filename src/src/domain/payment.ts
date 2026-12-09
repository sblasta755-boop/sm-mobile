// Mirrors the web client's lib/smartclean/payment.ts; keep both in step.
import type {
  PaymentConfig,
  EntryPaymentMethod,
  PaymentStatus,
  RegistrationConfig,
} from "@/api/client";

export const METHOD_LABEL: Record<EntryPaymentMethod, string> = {
  card: "Card",
  cash: "Cash",
  eft: "EFT",
};

export const METHOD_HINT: Record<EntryPaymentMethod, string> = {
  card: "Pay by card",
  cash: "Pay at the venue",
  eft: "Bank transfer",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  none: "Free",
  pending: "Payment due",
  paid: "Paid",
  waived: "Fee waived",
  refund_due: "Refund due",
  refunded: "Refunded",
};

/** "R 50.00" for 5000 in ZAR, in the browser's number style. */
export function formatMoney(minor: number, currency = "ZAR"): string {
  try {
    return (minor / 100).toLocaleString(undefined, { style: "currency", currency });
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`;
  }
}

/** Rands typed in a box ("50", "50.5", "R 1 250,00") to the whole cents the server stores; null when it is not an amount. */
export function toMinor(text: string): number | null {
  const cleaned = text.replace(/[^\d.,]/g, "").replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export const fromMinor = (minor: number): string =>
  minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);

/** What a player gives while entering a game (the player-facing flow is the web app; kept for shared logic). */
export interface EntryInput {
  paymentMethod?: EntryPaymentMethod;
  firstName?: string;
  lastName?: string;
  phone?: string;
}
type GamePlayerProfile = { firstName?: string | null; lastName?: string | null; phone?: string | null };

// ---- The form a host fills in: the entry fee and what players must give ----

export interface EntryDraft {
  charge: boolean;
  fee: string;
  methods: EntryPaymentMethod[];
  recommended: EntryPaymentMethod | "none";
  instructions: string;
  link: string;
  requirePaidToStart: boolean;
  fullName: boolean;
  phone: RegistrationConfig["phone"];
}

export const emptyEntryDraft = (): EntryDraft => ({
  charge: false,
  fee: "",
  methods: ["card", "cash"],
  recommended: "none",
  instructions: "",
  link: "",
  requirePaidToStart: true,
  fullName: false,
  phone: "off",
});

export function draftFromConfig(cfg: {
  payment?: PaymentConfig;
  registration?: RegistrationConfig;
}): EntryDraft {
  const p = cfg.payment;
  const r = cfg.registration;
  return {
    charge: Boolean(p),
    fee: p ? fromMinor(p.feeMinor) : "",
    methods: p?.methods ?? ["card", "cash"],
    recommended: p?.recommended ?? "none",
    instructions: p?.instructions ?? "",
    link: p?.link ?? "",
    requirePaidToStart: p?.requirePaidToStart ?? true,
    fullName: r?.fullName ?? false,
    phone: r?.phone ?? "off",
  };
}

/** The `payment` and `registration` settings to send for a draft. null clears what a template carried. */
export function configFromDraft(d: EntryDraft): {
  payment: PaymentConfig | null;
  registration: RegistrationConfig | null;
} {
  const fee = d.charge ? toMinor(d.fee) : null;
  return {
    payment:
      d.charge && fee
        ? {
            feeMinor: fee,
            currency: "ZAR",
            methods: d.methods,
            ...(d.recommended !== "none" && d.methods.includes(d.recommended)
              ? { recommended: d.recommended }
              : {}),
            ...(d.instructions.trim() ? { instructions: d.instructions.trim() } : {}),
            ...(d.link.trim() ? { link: d.link.trim() } : {}),
            requirePaidToStart: d.requirePaidToStart,
          }
        : null,
    registration: d.fullName || d.phone !== "off" ? { fullName: d.fullName, phone: d.phone } : null,
  };
}

/** Why a draft cannot be saved yet, or null. */
export function entryDraftProblem(d: EntryDraft): string | null {
  if (!d.charge) return null;
  const fee = toMinor(d.fee);
  if (!fee) return "Enter the entry fee";
  if (d.methods.length === 0) return "Choose at least one way to pay";
  if (d.link.trim() && !/^https:\/\/\S+$/i.test(d.link.trim()))
    return "The pay link must start with https://";
  return null;
}

/** One line for a game's fee, e.g. "R 50.00 entry". */
export function feeLabel(p: PaymentConfig | undefined): string | null {
  return p ? `${formatMoney(p.feeMinor, p.currency)} entry` : null;
}

// ---- What a player gives to enter ----

export interface EntryAnswers {
  firstName: string;
  lastName: string;
  phone: string;
  paymentMethod: EntryPaymentMethod | null;
}

/** The fields to ask a player now: only what the game wants that they have not already given. */
export function neededFields(
  reg: RegistrationConfig | undefined,
  have: Pick<GamePlayerProfile, "firstName" | "lastName" | "phone"> | null,
): { fullName: boolean; phone: "optional" | "required" | null } {
  const needName = Boolean(reg?.fullName) && !(have?.firstName?.trim() && have?.lastName?.trim());
  const phoneAsked = reg?.phone === "optional" || reg?.phone === "required";
  const needPhone = phoneAsked && !have?.phone?.trim();
  return { fullName: needName, phone: needPhone ? (reg!.phone as "optional" | "required") : null };
}

/** Why the answers are not enough to enter, or null. */
export function entryProblem(
  game: { payment?: PaymentConfig; registration?: RegistrationConfig },
  have: Pick<GamePlayerProfile, "firstName" | "lastName" | "phone"> | null,
  a: EntryAnswers,
): string | null {
  const need = neededFields(game.registration, have);
  if (need.fullName && !(a.firstName.trim() && a.lastName.trim()))
    return "Enter your name and surname";
  if (need.phone === "required" && !a.phone.trim()) return "Enter your cellphone number";
  if (game.payment && !a.paymentMethod) return "Choose how you will pay";
  return null;
}

/** What to send to the server for these answers. */
export function entryInput(game: { payment?: PaymentConfig }, a: EntryAnswers): EntryInput {
  return {
    ...(game.payment && a.paymentMethod ? { paymentMethod: a.paymentMethod } : {}),
    ...(a.firstName.trim() ? { firstName: a.firstName.trim() } : {}),
    ...(a.lastName.trim() ? { lastName: a.lastName.trim() } : {}),
    ...(a.phone.trim() ? { phone: a.phone.trim() } : {}),
  };
}

/** Whether entering this game needs anything beyond a tap: a fee to choose how to pay, or details to give. */
export function needsEntryForm(
  game: { payment?: PaymentConfig; registration?: RegistrationConfig },
  have: Pick<GamePlayerProfile, "firstName" | "lastName" | "phone"> | null,
): boolean {
  const need = neededFields(game.registration, have);
  return Boolean(game.payment) || need.fullName || need.phone !== null;
}
