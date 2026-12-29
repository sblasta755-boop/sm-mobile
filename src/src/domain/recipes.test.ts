import { wholeQty } from "./recipes";

describe("wholeQty", () => {
  it("accepts only whole numbers in range", () => {
    expect([" 3 ", "1000"].map((v) => wholeQty(v, 1000))).toEqual([3, 1000]);
    expect(["", "0", "1.5", "1001", "x"].map((v) => wholeQty(v, 1000))).toEqual(Array(5).fill(null));
  });
});
