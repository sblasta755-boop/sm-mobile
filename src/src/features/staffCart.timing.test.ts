import { setTiming, timingOf, toOrderLines, type CartLine } from "./staffCart";

const line: CartLine = { key: "k", itemId: "i", name: "Cake", qty: 1, optionIds: [], optionNames: [], note: "", unitMinor: 100 };

test("a line sends its course and hold only when chosen", () => {
  expect(toOrderLines([line])[0]).not.toHaveProperty("course");
  const [held] = setTiming([line], "k", "h3");
  expect(timingOf(held)).toBe("h3");
  expect(toOrderLines([held])[0]).toMatchObject({ course: 3, hold: true });
});
