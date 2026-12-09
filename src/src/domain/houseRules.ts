// Mirrors the web client's lib/smartclean/ruleSigns.ts (the data side); keep both in step.
import type { HouseRule } from "@/api/client";

export const RULE_ICONS = [
  "none",
  "sitting",
  "leaning",
  "drink",
  "bottle",
  "cigarette",
  "vape",
  "jump",
  "cue_pocket",
  "cue_hit",
  "ball_hand",
  "phone",
  "camera",
  "food",
  "chalk",
  "shoes",
  "shirt",
  "bag",
  "coins",
  "kids",
  "pets",
  "quiet",
  "clock",
  "rack",
  "cue_return",
  "bin",
] as const;

export const ICON_LABEL: Record<string, string> = {
  none: "No picture",
  sitting: "Sitting on table",
  leaning: "Leaning on table",
  drink: "Drink",
  bottle: "Bottle",
  cigarette: "Cigarette",
  vape: "Vape",
  jump: "Jump shot",
  cue_pocket: "Cue in pocket",
  cue_hit: "Hitting with the cue",
  ball_hand: "Touching the balls",
  phone: "Phone",
  camera: "Photos",
  food: "Food",
  chalk: "Chalk",
  shoes: "Shoes",
  shirt: "Dress code",
  bag: "Bags",
  coins: "Money on the table",
  kids: "Children",
  pets: "Pets",
  quiet: "Loud music",
  clock: "Time limit",
  rack: "Racking the balls",
  cue_return: "Return the cues",
  bin: "Bin your rubbish",
};

export const KIND_LABEL: Record<HouseRule["kind"], string> = {
  prohibit: "Not allowed",
  allow: "Allowed",
  note: "Good to know",
};

export const newRule = (): HouseRule => ({ id: "", text: "", detail: "", kind: "prohibit", icon: "none", show: true });

/** Why the rules cannot be saved yet, or null. */
export function rulesProblem(rules: HouseRule[]): string | null {
  if (rules.length > 30) return "At most 30 rules";
  if (rules.some((r) => !r.text.trim())) return "Every rule needs a title";
  return null;
}

/** The list with the rule at `index` moved by one place; unchanged at either end. */
export function moveRule(rules: HouseRule[], index: number, by: -1 | 1): HouseRule[] {
  const to = index + by;
  if (to < 0 || to >= rules.length) return rules;
  const next = [...rules];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item);
  return next;
}

/** A ready-made rule a venue can add with one tap, then edit. */
export type RuleTemplate = Omit<HouseRule, "id"> & { pack: string };

export const RULE_PACKS: { id: string; label: string; blurb: string }[] = [
  { id: "etiquette", label: "Pool table etiquette", blurb: "What to do and not do at the table" },
  { id: "venue", label: "Bar and venue", blurb: "House rules for the whole floor" },
  { id: "tournament", label: "Tournament night", blurb: "Fair play and timing for events" },
];

const r = (pack: string, text: string, icon: string, kind: HouseRule["kind"] = "prohibit", detail = ""): RuleTemplate => ({
  pack,
  text,
  detail,
  icon,
  kind,
  show: true,
});

export const RULE_TEMPLATES: RuleTemplate[] = [
  r(
    "etiquette",
    "No sitting on table",
    "sitting",
    "prohibit",
    "Sitting damages the cloth and the slate.",
  ),
  r("etiquette", "No leaning on table", "leaning", "prohibit", "Keep your weight off the rails."),
  r("etiquette", "No drinks on table", "drink", "prohibit", "Use the side shelf."),
  r("etiquette", "No bottles on table", "bottle"),
  r("etiquette", "No cigarettes on table", "cigarette", "prohibit", "A burn ruins the cloth."),
  r("etiquette", "No vaping at the table", "vape"),
  r("etiquette", "No jump shots", "jump", "prohibit", "They tear the cloth."),
  r("etiquette", "No cues in pockets", "cue_pocket"),
  r("etiquette", "No hitting the table with cues", "cue_hit"),
  r("etiquette", "No touching the balls", "ball_hand", "prohibit", "Only the player at the table."),
  r("etiquette", "Chalk away from the table", "chalk", "note", "Chalk dust marks the cloth."),
  r("etiquette", "Rack for the next player", "rack", "note"),
  r("etiquette", "Return cues to the rack", "cue_return", "note"),
  r("venue", "No outside food", "food"),
  r("venue", "No bags on the tables", "bag"),
  r("venue", "No photos without asking", "camera"),
  r("venue", "No pets", "pets"),
  r("venue", "Children must be supervised", "kids", "note"),
  r("venue", "Keep the music down", "quiet", "note"),
  r("venue", "Bin your rubbish", "bin", "note"),
  r("venue", "Dress code applies", "shirt", "note", "Shirts and shoes at all times."),
  r("venue", "No shoes off", "shoes"),
  r("tournament", "Winner stays on", "rack", "allow", "The winner plays the next challenger."),
  r("tournament", "Games are timed", "clock", "note"),
  r("tournament", "Be on time to your match", "clock", "note", "A late player may forfeit."),
  r("tournament", "No money on the table", "coins"),
  r("tournament", "Phones on silent", "phone", "note"),
  r("tournament", "Respect the referee", "none", "note"),
  r("tournament", "Shake hands after every match", "none", "allow"),
];

/** Templates for a pack (all when empty) that match a search, ignoring ones a venue already has. */
export function filterTemplates(pack: string, query: string, have: { text: string }[]): RuleTemplate[] {
  const q = query.trim().toLowerCase();
  const taken = new Set(have.map((h) => h.text.trim().toLowerCase()));
  return RULE_TEMPLATES.filter(
    (t) =>
      (!pack || t.pack === pack) &&
      (!q || t.text.toLowerCase().includes(q) || t.detail.toLowerCase().includes(q)) &&
      !taken.has(t.text.toLowerCase()),
  );
}
