import { useCallback, useEffect, useState } from "react";
import { Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";
import { appAlert } from "@/components/Dialog";
import { useSmartClean } from "@/features/store";
import { fetchClientsCsv, getClientStats, listClients, type ClientRow, type ClientStats } from "@/api/client";
import { summaryLines } from "@/domain/clientStats";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const PAGE = 30;

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : "never");

/**
 * People with a client account: search, how often they visit, and a CSV to share. Marketing is opt-in: each row shows
 * the person's choice, and "Agreed to marketing" narrows both the list and the file to those who said yes.
 * The server scopes the list to the manager's own sites, so nothing is filtered here.
 */
export default function ManageClients() {
  useThemeVersion();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState("");
  const [marketingOnly, setMarketingOnly] = useState(false);
  const [clients, setClients] = useState<ClientRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [marketingTotal, setMarketingTotal] = useState(0);
  const [stats, setStats] = useState<ClientStats | null>(null);

  // The search runs on the server (there can be thousands of clients), after a short pause in typing.
  useEffect(() => {
    const id = setTimeout(() => setApplied(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  const load = useCallback(
    async (append: boolean, from: number) => {
      if (!token) return;
      try {
        const res = await listClients(token, { q: applied || undefined, marketingOnly, limit: PAGE, offset: from });
        setTotal(res.total);
        setMarketingTotal(res.marketingTotal);
        setClients((prev) => (append && prev ? [...prev, ...res.clients] : res.clients));
      } catch (error) {
        appAlert("Could not load clients", error instanceof Error ? error.message : undefined);
        setClients([]);
      }
    },
    [token, applied, marketingOnly],
  );

  useEffect(() => {
    void load(false, 0);
  }, [load]);

  // The figures are a bonus above the list: if they cannot load, the list still works.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getClientStats(token)
      .then((s) => !cancelled && setStats(s))
      .catch(() => !cancelled && setStats(null));
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Returns the promise so the button stays busy (and a second tap does nothing) until the file is ready.
  async function shareCsv() {
    if (!token) return;
    try {
      const csv = await fetchClientsCsv(token, { q: applied || undefined, marketingOnly });
      await Share.share({ title: "Clients", message: csv });
    } catch (error) {
      appAlert("Could not export", error instanceof Error ? error.message : undefined);
    }
  }

  return (
    <Screen title="Clients" backTo="/manage-profile">
      {stats && stats.growth.total > 0 && (
        <Card style={styles.stats}>
          {summaryLines(stats).map((line) => (
            <View key={line.label} style={styles.statRow}>
              <Text style={styles.muted}>{line.label}</Text>
              <Text style={styles.name}>{line.value}</Text>
            </View>
          ))}
        </Card>
      )}
      <Text style={styles.muted}>
        {total} shown, {marketingTotal} agreed to marketing.
      </Text>
      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color={colors.mutedForeground} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search by name, email or phone"
          placeholderTextColor={colors.mutedForeground}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search clients"
        />
      </View>
      <View style={styles.switchRow}>
        <Switch value={marketingOnly} onValueChange={setMarketingOnly} />
        <Text style={styles.switchLabel}>Agreed to marketing</Text>
      </View>
      <View style={styles.actions}>
        <Button
          variant="outline"
          disabled={!clients?.length}
          onPress={shareCsv}
          icon={<Ionicons name="share-outline" size={18} color={colors.foreground} />}
        >
          Share CSV
        </Button>
      </View>

      {!clients ? (
        <Text style={styles.muted}>Loading clients...</Text>
      ) : clients.length === 0 ? (
        <Card>
          <Text style={styles.muted}>
            {applied || marketingOnly ? "No client matches." : "Nobody has created a client account yet."}
          </Text>
        </Card>
      ) : (
        <>
          {clients.map((c) => (
            <Card key={c.id} style={styles.row}>
              <Text style={styles.name} numberOfLines={1}>
                {c.displayName}
              </Text>
              <Text style={styles.muted} numberOfLines={1}>
                {c.email}
                {c.phone ? ` · ${c.phone}` : ""}
              </Text>
              <Text style={styles.muted}>
                {c.visits} {c.visits === 1 ? "visit" : "visits"} · last {day(c.lastVisitAt)}
              </Text>
              <View style={styles.badges}>
                {!c.emailVerified && <StatusBadge tone="muted" label="Email not verified" />}
                {c.marketingOptIn && <StatusBadge tone="success" label="Marketing" />}
                {c.status === "blocked" && <StatusBadge tone="warning" label="Blocked" />}
              </View>
            </Card>
          ))}
          {clients.length < total && (
            <Button variant="outline" onPress={() => load(true, clients.length)}>
              {`Show more (${total - clients.length} left)`}
            </Button>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    muted: { fontSize: typography.small, color: colors.mutedForeground, marginBottom: spacing.xs },
    searchRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.round,
      paddingHorizontal: spacing.lg,
      backgroundColor: colors.card,
      marginVertical: spacing.sm,
    },
    searchInput: { flex: 1, minHeight: 44, fontSize: typography.body, color: colors.foreground },
    switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
    switchLabel: { fontSize: typography.body, color: colors.foreground },
    actions: { gap: spacing.sm, marginBottom: spacing.md },
    stats: { marginBottom: spacing.md, gap: spacing.xs },
    statRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    row: { marginBottom: spacing.sm, gap: 2 },
    name: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    badges: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xs },
  }),
);
