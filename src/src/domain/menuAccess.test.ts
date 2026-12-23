import { NO_MENU_GRANTS, canChangeMenu, normaliseMenuAccess } from "./menuAccess";

describe("menu access", () => {
  it("nobody may change the menu until the server says so", () => {
    expect(canChangeMenu(normaliseMenuAccess(null))).toBe(false);
  });

  it("any one grant is enough", () => {
    const access = normaliseMenuAccess({ grants: { ...NO_MENU_GRANTS, availability: true } });
    expect(canChangeMenu(access)).toBe(true);
    expect(access.grants.items).toBe(false);
  });

  it("fills in grants the server did not send", () => {
    expect(normaliseMenuAccess({ grants: { items: true } as never }).grants.settings).toBe(false);
  });
});
