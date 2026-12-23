import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { markPrepReady } from "@/api/client";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { usePrep } from "@/components/usePrep";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { ticketText, waitingFor } from "@/features/prep";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** What this person's stations have to make, oldest first. For any role that receives for a station. */
export default function PrepScreen() {
  useThemeVersion();
  const { data, failed, load, token } = usePrep(true);
  const [query, setQuery] = useState("");
  const [station, setStation] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const sending = useRef(false);

  const ready = async (id: string) => {
    if (sending.current || !token) return;
    sending.current = true;
    setBusy(id);
    try {
      await markPrepReady(token, id);
    } catch (error) {
      appAlert("Could not mark it ready", error instanceof Error ? error.message : "Try again.");
    } finally {
      await load();
      sending.current = false;
      setBusy(null);
    }
  };

  if (!data) {
    return (
      <Screen title="Prep orders">
        {failed ? <Text style={styles.empty}>Could not load the orders. Trying again.</Text> : <ActivityIndicator color={colors.primary} />}
      </Screen>
    );
  }
  if (data.stations.length === 0) {
    return (
      <Screen title="Prep orders">
        <Text style={styles.empty}>No orders are sent to you. A manager sets this up on the web, under Tables, Menu, Where orders go.</Text>
      </Screen>
    );
  }

  const here = station ? data.tickets.filter((t) => t.stationId === station) : data.tickets;
  const shown = fuzzyFilter(here, query, ticketText);
  const chips = [{ id: null as string | null, label: "All" }, ...data.stations.map((s) => ({ id: s.id as string | null, label: s.name }))];

  return (
    <Screen title="Prep orders">
      <View style={styles.search}>
        <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
        <TextInput
          style={styles.input}
          accessibilityLabel="Search orders"
          placeholder="Search table, item or waiter"
          placeholderTextColor={colors.mutedForeground}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>
      {data.stations.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {chips.map((chip) => (
            <Pressable
              key={chip.id ?? "all"}
              accessibilityRole="button"
              accessibilityState={{ selected: station === chip.id }}
              onPress={() => setStation(chip.id)}
              style={[styles.chip, station === chip.id && styles.chipOn]}
            >
              <Text style={[styles.chipText, station === chip.id && styles.chipTextOn]}>{chip.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {shown.length === 0 ? <Text style={styles.empty}>{query.trim() ? "No order matches." : "Nothing waiting."}</Text> : null}
      {shown.map((ticket) => (
        <Card key={ticket.id} style={styles.ticket}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {ticket.tableName}
                {ticket.kind === "delivery" ? "  (Delivery)" : ""}
              </Text>
              <Text style={styles.hint}>
                {ticket.kind === "delivery" ? "" : `Order ${ticket.orderNumber} · `}
                {ticket.stationName}
                {ticket.waiterName ? ` · ${ticket.waiterName}` : ""}
                {ticket.readyBy ? ` · ready by ${new Date(ticket.readyBy).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
              </Text>
            </View>
            <Text style={styles.age}>{waitingFor(ticket.sentAt)}</Text>
          </View>
          {ticket.lines.map((line) => (
            <View key={line.id} style={styles.row}>
              <Text style={[styles.qty, line.removed && styles.removed]}>{line.qty}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.item, line.removed && styles.removed]}>{line.name}</Text>
                {line.options.length > 0 ? <Text style={[styles.hint, line.removed && styles.removed]}>{line.options.join(", ")}</Text> : null}
                {line.note ? <Text style={[styles.hint, line.removed && styles.removed]}>Note: {line.note}</Text> : null}
              </View>
            </View>
          ))}
          {ticket.note ? <Text style={styles.hint}>Order note: {ticket.note}</Text> : null}
          {ticket.canAct ? (
            <Button
              loading={busy === ticket.id}
              disabled={busy !== null}
              onPress={() => void ready(ticket.id)}
              icon={<Ionicons name="checkmark" size={18} color={colors.primaryForeground} />}
            >
              Ready
            </Button>
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    search: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      marginBottom: spacing.sm,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.input,
      backgroundColor: colors.background,
    },
    input: { flex: 1, fontSize: typography.body, color: colors.foreground, paddingVertical: spacing.sm },
    chips: { gap: spacing.sm, paddingBottom: spacing.sm },
    chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    empty: { fontSize: typography.body, color: colors.mutedForeground, textAlign: "center", padding: spacing.md },
    ticket: { gap: spacing.sm, marginBottom: spacing.md },
    row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
    title: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
    age: { fontSize: typography.small, fontWeight: "700", color: colors.foreground },
    qty: { minWidth: 28, textAlign: "center", fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    item: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    removed: { textDecorationLine: "line-through", color: colors.mutedForeground },
  }),
);
