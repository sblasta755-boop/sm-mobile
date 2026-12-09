import { clampStep } from "./formSteps";

describe("clampStep", () => {
  it("stays inside the list", () => {
    expect(clampStep(-1, 3)).toBe(0);
    expect(clampStep(1, 3)).toBe(1);
    expect(clampStep(9, 3)).toBe(2);
  });
});
