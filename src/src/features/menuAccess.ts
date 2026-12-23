import { useEffect, useState } from "react";
import { getMenuAccess } from "@/api/client";
import type { MenuAccess } from "@/types/smartclean";
import { NO_MENU_ACCESS, normaliseMenuAccess } from "@/domain/menuAccess";
import { useSmartClean } from "./store";

/**
 * What this person may change in the built-in menu, from the server (GET /table-service/menu/access).
 * Owners have all of it; anyone else has what an owner gave their role or them. Fails closed until the
 * answer lands. Presentation only - every menu endpoint enforces the same rules.
 */
export function useMenuAccess(): MenuAccess {
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [access, setAccess] = useState<MenuAccess>(NO_MENU_ACCESS);

  useEffect(() => {
    if (!token) {
      setAccess(NO_MENU_ACCESS);
      return;
    }
    let cancelled = false;
    getMenuAccess(token)
      .then((result) => !cancelled && setAccess(normaliseMenuAccess(result)))
      .catch(() => !cancelled && setAccess(NO_MENU_ACCESS));
    return () => {
      cancelled = true;
    };
  }, [token]);

  return access;
}
