import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { discardOrder, loadOrders, retryOrder, sendOrders, useOrders } from "@/features/orderQueue";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** Orders a waiter took with no connection: shows them and sends them once there is one. The web app's twin is
 * components/pos/PhoneOrders.tsx. */
export function PhoneOrders() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const userId = currentUser?.id;
  const mine = useOrders().filter((q) => q.userId === userId);
  const waiting = mine.filter((q) => !q.error).length;

  useEffect(() => {
    void loadOrders();
  }, []);
  useEffect(() => {
    if (!waiting || !token || !userId) return;
    void sendOrders(token, userId);
    const timer = setInterval(() => void sendOrders(token, userId), 10_000);
    return () => clearInterval(timer);
  }, [waiting, token, userId]);

  if (mine.length === 0) return null;
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Not sent to the kitchen yet ({mine.length})</Text>
      {mine.map((q) => (
        <View key={q.id} style={styles.entry}>
          <Text style={styles.body}>
            {q.label}, {new Date(q.createdAt).toLocaleTimeString()}
          </Text>
          <Text style={styles.hint}>{q.error ?? "Waiting for the connection"}</Text>
          <View style={styles.actions}>
            {q.error ? (
              <Button variant="outline" onPress={() => retryOrder(q.id)}>
                Send anyway
              </Button>
            ) : null}
            <Button
              variant="ghost"
              onPress={() =>
                appAlert(`Throw away: ${q.label}?`, "It will never reach the kitchen or the bill.", [
                  { text: "Keep", style: "cancel" },
                  { text: "Throw away", style: "destructive", onPress: () => discardOrder(q.id) },
                ])
              }
            >
              Discard
            </Button>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    box: { margin: spacing.md, padding: spacing.md, borderWidth: 2, borderColor: colors.warning, borderRadius: radius.xl, gap: spacing.sm, backgroundColor: colors.card },
    entry: { gap: 2 },
    actions: { flexDirection: "row", gap: spacing.sm },
    title: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    body: { fontSize: typography.small, color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
