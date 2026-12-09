import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { SelectField } from "@/components/SelectField";
import { getLeaderboard, type GamificationPeriod, type Leaderboard } from "@/api/client";
import { EVERYONE, EVERYONE_NOTE, PERIOD_LABEL, boardView } from "@/domain/gamification";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const MANAGERS = ["org_admin", "operations_manager", "site_manager", "supervisor"];
const ORG_WIDE = ["org_admin", "operations_manager"];

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** The named leaderboard for one site, for supervisors and managers. Point values are set on the web. */
export default function LeaderboardScreen() {
  useThemeVersion();
  const homePath = useHomePath();
  const { state, currentUser } = useSmartClean();
  const sites = state.sites.filter(
    (s) =>
      s.active &&
      (ORG_WIDE.includes(currentUser?.role ?? "") || (currentUser?.siteIds ?? []).includes(s.id)),
  );
  const [chosen, setChosen] = useState("");
  const site = sites.find((s) => s.id === chosen) ?? sites[0];
  const [period, setPeriod] = useState<GamificationPeriod>("week");
  const [view, setView] = useState(EVERYONE);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const offline = state.connectivity === "offline";
  const siteId = site?.id;

  useEffect(() => {
    if (!state.accessToken || !siteId || offline) return;
    let live = true;
    setBoard(null);
    setFailed(false);
    getLeaderboard(state.accessToken, siteId, period)
      .then((result) => live && setBoard(result))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [state.accessToken, siteId, period, offline]);

  if (currentUser && !MANAGERS.includes(currentUser.role)) return <Redirect href={homePath as never} />;

  const roles = board?.enabled ? board.roles : [];
  // A role picked on one site may not exist on the next.
  const shown = roles.some((r) => r.key === view) ? view : EVERYONE;
  const everyone = shown === EVERYONE;
  const entries = board?.enabled ? boardView(board.entries, shown) : [];

  return (
    <Screen title="Leaderboard" backTo={homePath}>
      {sites.length > 1 && (
        <SelectField
          label="Site"
          value={site?.name ?? ""}
          options={sites.map((s) => s.name)}
          onChange={(name) => setChosen(sites.find((s) => s.name === name)?.id ?? "")}
        />
      )}
      <View style={styles.chips}>
        {(["week", "month"] as const).map((p) => (
          <Chip key={p} label={PERIOD_LABEL[p]} on={p === period} onPress={() => setPeriod(p)} />
        ))}
      </View>

      {!site && <Text style={styles.muted}>You have no site to show.</Text>}
      {offline && <Text style={styles.muted}>The leaderboard needs a connection to load.</Text>}
      {!offline && failed && <Text style={styles.error}>Could not load the leaderboard.</Text>}
      {!!site && !offline && !failed && !board && <ActivityIndicator color={colors.primary} />}
      {board && !board.enabled && (
        <Card>
          <Text style={styles.muted}>Gamification is switched off for {board.siteName}.</Text>
        </Card>
      )}

      {roles.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[{ key: EVERYONE, label: "Everyone" }, ...roles].map((r) => (
            <Chip key={r.key} label={r.label} on={r.key === shown} onPress={() => setView(r.key)} />
          ))}
        </ScrollView>
      )}
      {roles.length > 0 && everyone && <Text style={styles.note}>{EVERYONE_NOTE}</Text>}
      {board?.enabled && entries.length === 0 && (
        <Card>
          <Text style={styles.muted}>No one at this site takes part yet.</Text>
        </Card>
      )}

      {entries.map((entry) => (
        <Pressable
          key={entry.userId}
          accessibilityRole="button"
          accessibilityState={{ expanded: open === entry.userId }}
          onPress={() => setOpen(open === entry.userId ? null : entry.userId)}
        >
          <Card style={styles.row}>
            <View style={styles.main}>
              <View style={[styles.rank, entry.rank !== null && entry.rank <= 3 && styles.rankTop]}>
                <Text style={styles.rankText}>{entry.rank ?? "-"}</Text>
              </View>
              <View style={styles.who}>
                <Text style={styles.name} numberOfLines={1}>
                  {entry.name}
                </Text>
                <Text style={styles.small}>
                  {entry.roleLabel}
                  {everyone ? ` · ${entry.points} pts` : ""}
                </Text>
              </View>
              {entry.streak > 0 && (
                <View style={styles.streak}>
                  <Ionicons name="flame" size={14} color={colors.warning} />
                  <Text style={styles.small}>{entry.streak}</Text>
                </View>
              )}
              <Text style={styles.score}>{everyone ? `${entry.everyoneScore}/100` : `${entry.points} pts`}</Text>
            </View>
            {open === entry.userId &&
              (entry.breakdown.length === 0 ? (
                <Text style={styles.small}>Nothing scored yet.</Text>
              ) : (
                entry.breakdown.map((line) => (
                  <View key={line.label} style={styles.line}>
                    <Text style={styles.small}>
                      {line.label}
                      {line.count !== null ? ` × ${line.count}` : ""}
                    </Text>
                    <Text style={styles.small}>+{line.points}</Text>
                  </View>
                ))
              ))}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chips: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    chipTextOn: { color: colors.white },
    muted: { fontSize: typography.body, color: colors.mutedForeground },
    note: { fontSize: typography.small, color: colors.mutedForeground, marginBottom: spacing.md },
    error: { fontSize: typography.body, color: colors.destructive },
    row: { marginBottom: spacing.sm, gap: spacing.xs },
    main: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    rank: {
      width: 30,
      height: 30,
      borderRadius: radius.xl,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.muted,
    },
    rankTop: { backgroundColor: colors.infoSoft },
    rankText: { fontSize: typography.small, fontWeight: "800", color: colors.foreground },
    who: { flex: 1, minWidth: 0 },
    name: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    small: { fontSize: typography.small, color: colors.mutedForeground },
    streak: { flexDirection: "row", alignItems: "center", gap: 2 },
    score: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    line: { flexDirection: "row", justifyContent: "space-between" },
  }),
);
