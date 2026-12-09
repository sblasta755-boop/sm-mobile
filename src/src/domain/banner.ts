// Mirrors the web client's lib/smartclean/banner.ts; keep both in step.
import type { BannerConfig } from "@/api/client";

/** What a host picks for one game; "default" follows the organisation's banner. */
export type BannerChoice = "default" | "theme" | "color" | "image";

export interface BannerDraft {
  choice: BannerChoice;
  color: string;
  image: string;
  darken: number;
}

export const BANNER_PRESETS = ["#0f766e", "#1d4ed8", "#7c3aed", "#be123c", "#c2410c", "#15803d", "#0f172a", "#ca8a04"];

export const emptyBannerDraft = (): BannerDraft => ({ choice: "default", color: BANNER_PRESETS[0], image: "", darken: 35 });

export function draftFromBanner(b: BannerConfig | null | undefined): BannerDraft {
  const base = emptyBannerDraft();
  if (!b) return base;
  return { choice: b.mode, color: b.color ?? base.color, image: b.image ?? "", darken: b.darken ?? base.darken };
}

/** The banner to save: null means "follow the organisation" (or the theme, for the organisation's own). */
export function bannerFromDraft(d: BannerDraft): BannerConfig | null {
  if (d.choice === "default") return null;
  if (d.choice === "theme") return { mode: "theme" };
  if (d.choice === "color") return { mode: "color", color: d.color };
  return { mode: "image", image: d.image, darken: d.darken };
}

export function bannerDraftProblem(d: BannerDraft): string | null {
  if (d.choice === "color" && !/^#[0-9a-fA-F]{6}$/.test(d.color)) return "Pick a colour for the banner";
  if (d.choice === "image" && !d.image) return "Upload an image for the banner";
  return null;
}

/** True when white text reads better than dark text on this colour. */
export function prefersLightText(hex: string): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return true;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) < 0.5;
}

/** The darkening layer over a picture, as an rgba string. */
export function imageShade(darken: number): string {
  return `rgba(0,0,0,${Math.max(0, Math.min(80, darken)) / 100})`;
}
