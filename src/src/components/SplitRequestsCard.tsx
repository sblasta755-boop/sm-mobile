import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { decideTableSplitRequest } from "@/api/client";
import { actionErrorMessage } from "@/features/tableActions";
import type { TableSession } from "@/types/smartclean";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/**
 * Waiters asking to share the table this waiter serves. Accepting splits the table and gives the asker the new part;
 * declining tells them no. The web app has the same card (smart-property-operations/src/src/components/smartclean/
 * tables/SplitRequestsCard.tsx): keep the wording in step.
 */
export function SplitRequestsCard({
  token,
  requests,
  section,
  onDecided,
  onHandedOver,
}: {
  token: string;
  requests: NonNullable<TableSession["splitRequests"]>;
  /** After an answer: reload the table (an accept turns it into part A). */
  onDecided: () => void;
  /** The part of a split table this screen is, if any. */
  section?: string | null;
  /** Accepting gave this part away: leave its screen. */
  onHandedOver?: () => void;
}) {
  useThemeVersion();
  const [busy, setBusy] = useState<string | null>(null);

  const answer = async (id: string, accept: boolean) => {
    if (busy) return;
    setBusy(id);
    let gaveAway = false;
    try {
      await decideTableSplitRequest(token, id, accept);
      gaveAway = accept && !!section && !!onHandedOver;
    } catch (e) {
      appAlert("Could not do that", actionErrorMessage(e));
    } finally {
      setBusy(null);
      if (gaveAway) onHandedOver?.();
      else onDecided();
    }
  };

  return (
    <View style={styles.card} accessibilityLabel="Requests to share this table">
      {requests.map((request) => (
        <View key={request.id} style={{ gap: spacing.sm }}>
          <View style={styles.row}>
            <Ionicons name="git-branch-outline" size={18} color={colors.primary} style={{ marginTop: 1 }} />
            <Text style={styles.text}>
              <Text style={styles.bold}>{request.requesterName ?? "A waiter"}</Text>{" "}
              {section
                ? `asks to take part ${section}. If you accept, it moves to them.`
                : "asks to share this table. If you accept, it is split and they take a part."}
            </Text>
          </View>
          <View style={styles.row}>
            <Button style={{ flex: 1 }} loading={busy === request.id} disabled={busy !== null} onPress={() => void answer(request.id, true)}>
              Accept
            </Button>
            <Button style={{ flex: 1 }} variant="outline" disabled={busy !== null} onPress={() => void answer(request.id, false)}>
              Decline
            </Button>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      gap: spacing.md,
      padding: spacing.md,
      marginBottom: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: `${colors.primary}4D`,
      backgroundColor: `${colors.primary}0D`,
    },
    row: { flexDirection: "row", gap: spacing.sm },
    text: { flex: 1, fontSize: typography.small, color: colors.foreground },
    bold: { fontWeight: "800" },
  }),
);
