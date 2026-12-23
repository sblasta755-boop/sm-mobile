import type { MenuAccess, MenuGrantKey } from "@/types/smartclean";

export const NO_MENU_GRANTS: Record<MenuGrantKey, boolean> = {
  items: false,
  categories: false,
  availability: false,
  comments: false,
  settings: false,
};

export const NO_MENU_ACCESS: MenuAccess = { grants: NO_MENU_GRANTS, owner: false };

/** What the server said, with every grant filled in. */
export function normaliseMenuAccess(raw: Partial<MenuAccess> | null | undefined): MenuAccess {
  return { owner: Boolean(raw?.owner), grants: { ...NO_MENU_GRANTS, ...(raw?.grants ?? {}) } };
}

/** Someone with any menu grant has something to offer in a menu screen. */
export const canChangeMenu = (access: MenuAccess) => Object.values(access.grants).some(Boolean);
