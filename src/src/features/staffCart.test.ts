import { addButtonLabel, addToCart, cartCount, cartTotal, missingChoice, orderable, setQty, toOrderLines, toggleChoice, unavailableNote } from "./staffCart";

const size = {
  name: "Size",
  required: true,
  max: 1,
  choices: [
    { id: "small", name: "Small", priceMinor: 0 },
    { id: "big", name: "Big", priceMinor: 1000 },
  ],
};
const pizza = { id: "p", name: "Pizza", priceMinor: 9000, isAvailable: true, options: [size] };

describe("waiter basket", () => {
  it("merges the same item and choices, keeps different notes apart, and prices extras", () => {
    let cart = addToCart([], pizza, 1, ["big"], "", 99);
    cart = addToCart(cart, pizza, 2, ["big"], " ", 99);
    cart = addToCart(cart, pizza, 1, ["big"], "no basil", 99);
    expect(cart.map((l) => l.qty)).toEqual([3, 1]);
    expect(cartCount(cart)).toBe(4);
    expect(cartTotal(cart)).toBe(40000);
    expect(toOrderLines(cart)[0]).toEqual({ itemId: "p", qty: 3, optionIds: ["big"], note: undefined });
  });

  it("caps and removes quantities", () => {
    const cart = addToCart([], pizza, 200, ["small"], "", 99);
    expect(cart[0].qty).toBe(99);
    expect(setQty(cart, cart[0].key, 0, 99)).toEqual([]);
  });

  it("knows what is still to choose and why something cannot be added", () => {
    expect(missingChoice(pizza, [])?.name).toBe("Size");
    expect(toggleChoice(size, ["small"], "big")).toEqual(["big"]);
    expect(orderable({ ...pizza, isAvailable: false })).toBe(false);
    expect(unavailableNote({ ...pizza, scheduleOpen: false, scheduleLabel: "Fridays" })).toBe("Available Fridays");
    expect(addButtonLabel(2, "R 180")).toBe("Add 2 items to bill - R 180");
  });
});
