import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { getPrepOrders } from "@/api/client";
import { useSmartClean } from "@/features/store";
import type { PrepState } from "@/types/smartclean";

const POLL_MS = 10_000;

/** This person's stations and what is waiting there, refreshed while the screen is in front. */
export function usePrep(enabled: boolean) {
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [data, setData] = useState<PrepState | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    if (!token || !enabled) return;
    try {
      setData(await getPrepOrders(token));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [token, enabled]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => void load(), POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  return { data, failed, load, token };
}
