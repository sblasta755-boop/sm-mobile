import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { askToSplitTable, cancelTableSplitRequest, getTableSplitRequest } from "@/api/client";
import { actionErrorMessage } from "@/features/tableActions";
import { SPLIT_POLL_MS, askPartLabel, phaseOf, splitAskLabel, splitAskMessage } from "@/features/splitRequests";
import type { TableSplitRequestRecord } from "@/types/smartclean";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/**
 * Shown to a waiter who scanned a table somebody else serves: ask them to split it. The serving waiter is notified
 * and answers on their phone; this waits for the answer and, when accepted, opens the part the asker was given. The
 * web app has the same panel (smart-property-operations/src/src/components/smartclean/tables/SplitAskPanel.tsx):
 * keep the wording in step.
 */
export function SplitAskPanel({
  token,
  value,
  section,
  servedBy,
  askLabel,
  onAccepted,
}: {
  token: string;
  /** The scanned table code. */
  value: string;
  section?: string | null;
  servedBy?: string | null;
  /** The button's words, when it asks about one part of a split table. */
  askLabel?: string;
  /** The session id of the part you were given, once accepted. */
  onAccepted: (sessionId: string) => void;
}) {
  useThemeVersion();
  const [request, setRequest] = useState<TableSplitRequestRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const phase = phaseOf(request);
  // A part that was refused is not asked for again: choose another.
  const refusedPart = !!section && phase === "declined";
  const idleLabel = askLabel ?? (section ? askPartLabel({ label: section, servedByName: servedBy }) : splitAskLabel(servedBy));
  const opened = useRef(false);

  // While waiting, ask the server how it went; a push notification tells the waiter too, but must not be relied on.
  useEffect(() => {
    if (!request || phase !== "waiting") return;
    const timer = setInterval(() => {
      getTableSplitRequest(token, request.id)
        .then(setRequest)
        .catch(() => undefined);
    }, SPLIT_POLL_MS);
    return () => clearInterval(timer);
  }, [request, phase, token]);

  useEffect(() => {
    if (phase === "accepted" && request?.newSessionId && !opened.current) {
      opened.current = true;
      onAccepted(request.newSessionId);
    }
  }, [phase, request, onAccepted]);

  const run = async (fn: () => Promise<TableSplitRequestRecord>) => {
    if (busy) return;
    setBusy(true);
    try {
      setRequest(await fn());
    } catch (e) {
      appAlert("Could not do that", actionErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const message = splitAskMessage(phase, request?.servedByName ?? servedBy, section);
  return (
    <View style={styles.panel} accessibilityLiveRegion="polite">
      {phase === "idle" || phase === "declined" || phase === "expired" || phase === "cancelled" ? (
        <>
          {phase !== "idle" ? <Text style={styles.text}>{message}</Text> : null}
          {!refusedPart ? (
            <Button
              loading={busy}
              onPress={() => void run(() => askToSplitTable(token, { value, section }))}
              icon={<Ionicons name="git-branch-outline" size={16} color={colors.primaryForeground} />}
            >
              {phase === "idle" ? idleLabel : "Ask again"}
            </Button>
          ) : null}
          {phase === "idle" && !section ? <Text style={styles.hint}>Two parties at one table? The waiter can split it so you take one part.</Text> : null}
        </>
      ) : (
        <>
          <Text style={styles.title}>{message}</Text>
          {phase === "waiting" && request ? (
            <Button variant="outline" loading={busy} onPress={() => void run(() => cancelTableSplitRequest(token, request.id))}>
              Cancel request
            </Button>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    panel: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    title: { fontSize: typography.small, fontWeight: "700", color: colors.foreground },
    text: { fontSize: typography.small, color: colors.mutedForeground },
    hint: { fontSize: typography.tiny, color: colors.mutedForeground },
  }),
);
