import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { goingToTable, listWaitingTables, type WaitingTable } from "@/api/client";
import { elapsedLabel } from "@/features/tableRisk";
import { colors, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const POLL_MS = 20_000;

/** Tables where a guest is asking and nobody has claimed them, with "I'm going" so two waiters don't both walk
 * over. Shows nothing when there are none. */
export function WaitingTables({ token }: { token: string }) {
  useThemeVersion();
  const [tables, setTables] = useState<WaitingTable[]>([]);

  const load = useCallback(async () => {
    // Best-effort: the list keeps its last state until the next successful fetch.
    await listWaitingTables(token).then(setTables).catch(() => {});
  }, [token]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  if (tables.length === 0) return null;
  return (
    <Card style={styles.card}>
      <Text style={styles.title}>Waiting for a waiter</Text>
      {tables.map((table) => (
        <View key={table.locationId} style={styles.row}>
          <View style={styles.copy}>
            <Text style={styles.name}>{table.name}</Text>
            <Text style={styles.meta}>
              Waiting {elapsedLabel(table.since)}
              {table.mine ? " · You are going" : table.respondingByName ? ` · ${table.respondingByName} is going` : ""}
            </Text>
          </View>
          {!table.respondingByName && (
            <Button
              fullWidth={false}
              variant="outline"
              onPress={async () => {
                const result = await goingToTable(token, table.locationId);
                if (result.outcome !== "done") appAlert(table.name, result.message);
                await load();
              }}
            >
              I&apos;m going
            </Button>
          )}
        </View>
      ))}
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  card: { marginBottom: spacing.md, gap: spacing.sm },
  title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  copy: { flex: 1, gap: 2 },
  name: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
  meta: { fontSize: typography.small, color: colors.mutedForeground },
}));
