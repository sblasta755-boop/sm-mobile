import { MANAGERS } from "@/domain/events";
import { useModules } from "@/features/modules";
import { useSmartClean } from "@/features/store";

/** Events are switched on per organisation by the platform; people then see the events their sites belong to. */
export function useEventsOn(): boolean {
  return useModules().has("events");
}

/** Organisation administrators and operations managers manage events; the server enforces it too. */
export function useCanManageEvents(): boolean {
  const { currentUser } = useSmartClean();
  return !!currentUser && MANAGERS.includes(currentUser.role);
}
