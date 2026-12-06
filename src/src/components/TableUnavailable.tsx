import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { elapsedLabel } from "@/features/tableRisk";
import { groupRequests } from "@/features/tableRequests";
import type { TableRequest, TableRequestKind, TableResolve } from "@/types/smartclean";
import { colors, radius, shadows, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

export const REQUEST_INFO: Record<TableRequestKind, { label: string; icon: keyof typeof Ionicons.glyphMap; tone: () => string }> = {
  assistance: { label: "Needs help", icon: "hand-left-outline", tone: () => colors.primary },
  menu: { label: "Wants the menu", icon: "book-outline", tone: () => colors.primary },
  bill: { label: "Wants the bill", icon: "receipt-outline", tone: () => colors.warning },
  complaint: { label: "Has a complaint", icon: "alert-circle-outline", tone: () => colors.destructive },
  compliment: { label: "Left a compliment", icon: "heart-outline", tone: () => colors.success },
};

/** Complaints first, then the longest-waiting. */
export function sortRequests(requests: TableRequest[]) {
  return [...requests].sort(
    (a, b) =>
      Number(b.kind === "complaint") - Number(a.kind === "complaint") ||
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

/** Shown when a table notification is opened but there is no session of yours to show: nobody has taken the table yet,
 * someone else has it, or it is over. Says which, shows what guests asked for, and offers the one next step. */
export function TableUnavailable({ info, canClaim }: { info: TableResolve; canClaim: boolean }) {
  useThemeVersion();
  const name = info.locationName ?? "Table";
  const unclaimed = info.state === "unclaimed";
  const elsewhere = info.state === "elsewhere";
  const tone = unclaimed ? colors.warning : colors.mutedForeground;
  const heading = unclaimed ? "Nobody has this table yet" : elsewhere ? `${info.servedByName ?? "Another waiter"} has this table` : "Nothing open on this table";
  const sub = unclaimed
    ? info.siteName ?? "Take it to answer the guests."
    : elsewhere
      ? "It is being served, so there is nothing for you to do."
      : "It may have ended or already been handled.";

  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={[styles.tile, { backgroundColor: `${tone}1F` }]}>
          <Text style={styles.tileText} numberOfLines={1} adjustsFontSizeToFit>
            {name}
          </Text>
        </View>
        <View style={styles.copy}>
          <Text style={styles.heading}>{heading}</Text>
          <Text style={styles.sub}>{sub}</Text>
        </View>
      </View>

      {unclaimed && info.requests.length > 0 && (
        <View style={styles.panel}>
          <Text style={styles.eyebrow}>Guests are waiting</Text>
          {groupRequests(info.requests).map((group) => {
            const kind = REQUEST_INFO[group.kind as TableRequestKind] ?? REQUEST_INFO.assistance;
            const color = kind.tone();
            return (
              <View key={group.kind} style={[styles.req, { borderColor: `${color}40` }]}>
                <View style={[styles.reqIcon, { backgroundColor: `${color}1F` }]}>
                  <Ionicons name={kind.icon} size={20} color={color} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.reqTitle}>{kind.label}</Text>
                    {group.count > 1 ? (
                      <View style={styles.countPill} accessibilityLabel={`${group.count} requests`}>
                        <Text style={styles.countText}>x{group.count}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.sub}>Waiting {elapsedLabel(group.oldestAt)}</Text>
                  {group.notes.map((note) => (
                    <Text key={note} style={styles.note}>
                      {note}
                    </Text>
                  ))}
                  {group.moreNotes > 0 ? <Text style={styles.sub}>+{group.moreNotes} more notes</Text> : null}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {unclaimed && canClaim ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/scan")}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
        >
          <Ionicons name="qr-code-outline" size={20} color={colors.primaryForeground} />
          <Text style={styles.primaryText}>Scan the table QR to take it</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace("/tables")}
        style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
      >
        <Text style={styles.secondaryText}>Back to my tables</Text>
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { gap: spacing.md },
  pressed: { opacity: 0.85, transform: [{ scale: 0.975 }] },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    ...shadows.card,
  },
  tile: { minWidth: 72, height: 72, paddingHorizontal: spacing.sm, borderRadius: radius.xl + 2, alignItems: "center", justifyContent: "center" },
  tileText: { fontSize: 30, fontWeight: "800", color: colors.foreground, textTransform: "capitalize" },
  copy: { flex: 1, gap: 4 },
  heading: { fontSize: typography.h1, fontWeight: "800", color: colors.foreground },
  sub: { fontSize: typography.small, color: colors.mutedForeground },
  panel: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.xl + 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  eyebrow: { fontSize: typography.tiny, fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.2, color: colors.mutedForeground, paddingHorizontal: spacing.xs },
  req: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.xl + 2, borderWidth: 1, backgroundColor: colors.background },
  reqIcon: { width: 44, height: 44, borderRadius: radius.xl, alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  countPill: { borderRadius: radius.round, backgroundColor: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  countText: { fontSize: typography.small, fontWeight: "800", color: colors.primaryForeground },
  reqTitle: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
  note: { fontSize: typography.body, fontStyle: "italic", color: colors.foreground },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, minHeight: 52, borderRadius: radius.xl, backgroundColor: colors.primary },
  primaryText: { fontSize: typography.body, fontWeight: "700", color: colors.primaryForeground },
  secondary: { alignItems: "center", justifyContent: "center", minHeight: 48, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border },
  secondaryText: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
}));
