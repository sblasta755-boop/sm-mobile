import { RULE_ICONS, RULE_TEMPLATES, filterTemplates, moveRule, newRule, rulesProblem } from "./houseRules";

const r = (text: string) => ({ ...newRule(), text });

describe("house rules", () => {
  it("asks for a title on every rule and caps the list", () => {
    expect(rulesProblem([newRule()])).not.toBeNull();
    expect(rulesProblem([r("No drinks")])).toBeNull();
    expect(rulesProblem(Array.from({ length: 31 }, (_, i) => r(`r${i}`)))).not.toBeNull();
  });

  it("moves a rule up or down and stops at the ends", () => {
    const list = [r("a"), r("b"), r("c")];
    expect(moveRule(list, 1, -1).map((x) => x.text)).toEqual(["b", "a", "c"]);
    expect(moveRule(list, 1, 1).map((x) => x.text)).toEqual(["a", "c", "b"]);
    expect(moveRule(list, 0, -1)).toBe(list);
    expect(moveRule(list, 2, 1)).toBe(list);
  });
});

describe("rule templates", () => {
  it("are valid rules with known pictures", () => {
    for (const t of RULE_TEMPLATES) {
      expect(t.text.length).toBeGreaterThan(0);
      expect(t.text.length).toBeLessThanOrEqual(60);
      expect(RULE_ICONS as readonly string[]).toContain(t.icon);
    }
  });

  it("hide the ones a venue already has and honour pack and search", () => {
    expect(filterTemplates("", "", [{ text: " no drinks on TABLE " }]).some((t) => t.text === "No drinks on table")).toBe(false);
    expect(filterTemplates("tournament", "", []).every((t) => t.pack === "tournament")).toBe(true);
    expect(filterTemplates("", "cigarette", []).map((t) => t.text)).toEqual(["No cigarettes on table"]);
  });
});
