import { useModules } from "@/features/modules";

/** Games are switched on per organisation by the platform. */
export function useGamesOn(): boolean {
  return useModules().has("games");
}
