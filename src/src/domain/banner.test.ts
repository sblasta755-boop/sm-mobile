import { bannerDraftProblem, bannerFromDraft, draftFromBanner, imageShade, prefersLightText } from "./banner";

describe("banner", () => {
  it("round-trips a draft", () => {
    expect(bannerFromDraft(draftFromBanner(undefined))).toBeNull();
    expect(bannerFromDraft(draftFromBanner({ mode: "theme" }))).toEqual({ mode: "theme" });
    expect(bannerFromDraft(draftFromBanner({ mode: "color", color: "#abcdef" }))).toEqual({ mode: "color", color: "#abcdef" });
    expect(bannerFromDraft(draftFromBanner({ mode: "image", image: "images/x.jpg", darken: 50 }))).toEqual({
      mode: "image",
      image: "images/x.jpg",
      darken: 50,
    });
  });

  it("refuses an incomplete colour or image", () => {
    const d = draftFromBanner(undefined);
    expect(bannerDraftProblem({ ...d, choice: "color", color: "red" })).not.toBeNull();
    expect(bannerDraftProblem({ ...d, choice: "image", image: "" })).not.toBeNull();
    expect(bannerDraftProblem({ ...d, choice: "color", color: "#123456" })).toBeNull();
    expect(bannerDraftProblem({ ...d, choice: "default" })).toBeNull();
  });

  it("picks readable text and clamps the shade", () => {
    expect(prefersLightText("#0f172a")).toBe(true);
    expect(prefersLightText("#fde68a")).toBe(false);
    expect(imageShade(200)).toBe("rgba(0,0,0,0.8)");
  });
});
