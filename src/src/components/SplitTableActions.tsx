import { useEffect, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { getTableColleagues, handOverTableSession, mergeTableSession, splitTableSession } from "@/api/client";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { actionErrorMessage } from "@/features/tableActions";
import { PART_COUNTS } from "@/features/tableSplit";
import type { TableSession } from "@/types/smartclean";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/**
 * What a waiter can do with a long table that seats more than one party: split it into parts (each its own session,
 * waiter, requests, orders and bill), hand a part to a colleague, and put it back together. The web app has the same
 * actions (smart-property-operations/src/src/components/smartclean/tables/SplitTableActions.tsx): keep the wording
 * and order in step.
 */
export function SplitTableActions({
  token,
  session,
  onSession,
  onHandedOver,
}: {
  token: string;
  session: TableSession;
  /** The table's own session after a split or merge. */
  onSession: (row: TableSession) => void;
  /** The table now belongs to a colleague: leave its screen. */
  onHandedOver: () => void;
}) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const [dialog, setDialog] = useState<"split" | "handover" | "merge" | null>(null);
  const [parts, setParts] = useState<number>(2);
  const [colleagues, setColleagues] = useState<{ id: string; name: string | null }[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const split = !!session.section;
  const shown = colleagues && fuzzyFilter(colleagues, query, (c) => [c.name ?? c.id]);
  // A colleague the search has hidden cannot be handed the table by accident.
  const chosen = shown?.some((c) => c.id === pick) ? pick : null;

  useEffect(() => {
    if (dialog === "split") setParts(split ? 3 : 2);
    if (dialog !== "handover") return;
    setColleagues(null);
    setPick(null);
    setQuery("");
    getTableColleagues(token, session.siteId)
      .then(setColleagues)
      .catch((e) => {
        appAlert("Could not load colleagues", actionErrorMessage(e));
        setColleagues([]);
      });
  }, [dialog, token, session.siteId, split]);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setDialog(null);
    } catch (e) {
      appAlert("Could not do that", actionErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={18} color={colors.foreground} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );

  const sheet = (title: string, body: string | null, children: React.ReactNode, footer: React.ReactNode) => (
    <Modal visible transparent animationType="slide" onRequestClose={() => setDialog(null)}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.scrim} accessibilityLabel="Close" onPress={() => setDialog(null)} />
        <View style={[styles.sheet, { paddingBottom: spacing.lg + insets.bottom }]}>
          <View style={styles.grabber} />
          <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{title}</Text>
            {body ? <Text style={styles.sheetText}>{body}</Text> : null}
            {children}
            <View style={{ gap: spacing.xs }}>
              {footer}
              <Pressable accessibilityRole="button" onPress={() => setDialog(null)} style={styles.cancel}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  return (
    <View style={styles.card} accessibilityLabel="Table parts">
      <Text style={styles.eyebrow}>{split ? `You are serving part ${session.section}` : "Two parties at this table?"}</Text>
      {!split ? (
        <Text style={styles.hint}>Split it into parts so each party gets its own requests, orders and bill, and its own waiter.</Text>
      ) : null}
      <View style={styles.actions}>
        {action(split ? "Add a part" : "Split table", "git-branch-outline", () => setDialog("split"))}
        {action("Hand over", "swap-horizontal-outline", () => setDialog("handover"))}
        {split ? action("Merge back", "git-merge-outline", () => setDialog("merge")) : null}
      </View>

      {dialog === "split"
        ? sheet(
            split ? "Add a part" : "Split this table",
            "How many parts in all? Guests scan the same code and choose theirs.",
            <View style={styles.counts} accessibilityRole="radiogroup">
              {PART_COUNTS.map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: parts === n }}
                  accessibilityLabel={`${n} parts`}
                  onPress={() => setParts(n)}
                  style={[styles.count, parts === n && styles.countOn]}
                >
                  <Text style={[styles.countText, parts === n && styles.countTextOn]}>{n}</Text>
                </Pressable>
              ))}
            </View>,
            <Button
              loading={busy}
              onPress={() =>
                void run(async () => {
                  const rows = await splitTableSession(token, session.id, parts);
                  onSession(rows[0]);
                })
              }
            >
              {split ? "Add" : "Split"}
            </Button>,
          )
        : null}

      {dialog === "handover"
        ? sheet(
            `Hand ${split ? `part ${session.section}` : "this table"} over`,
            "Pick a colleague who is clocked in at this site.",
            <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
              {colleagues === null ? <ActivityIndicator color={colors.primary} /> : null}
              {colleagues?.length === 0 ? <Text style={styles.empty}>Nobody else is clocked in at this site.</Text> : null}
              {colleagues?.length ? (
                <View style={styles.search}>
                  <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
                  <TextInput
                    style={styles.searchInput}
                    accessibilityLabel="Search colleagues"
                    placeholder="Search by name"
                    placeholderTextColor={colors.mutedForeground}
                    value={query}
                    onChangeText={setQuery}
                    autoCorrect={false}
                    returnKeyType="search"
                  />
                </View>
              ) : null}
              {colleagues?.length && shown?.length === 0 ? <Text style={styles.empty}>No colleague matches that name.</Text> : null}
              {/* Grows with the names up to a limit, then scrolls, so the buttons stay in reach. */}
              <ScrollView style={styles.people} contentContainerStyle={{ gap: spacing.sm }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {shown?.map((c) => (
                  <Pressable
                    key={c.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: pick === c.id }}
                    accessibilityLabel={c.name ?? c.id}
                    onPress={() => setPick(c.id)}
                    style={[styles.person, pick === c.id && styles.personOn]}
                  >
                    <Text style={styles.personText}>{c.name ?? c.id}</Text>
                    {pick === c.id ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </View>,
            <Button
              loading={busy}
              disabled={!chosen}
              onPress={() =>
                void run(async () => {
                  await handOverTableSession(token, session.id, chosen as string);
                  onHandedOver();
                })
              }
            >
              Hand over
            </Button>,
          )
        : null}

      {dialog === "merge"
        ? sheet(
            "Put the table back together?",
            "The other parts are closed. This only works when they are yours and have no requests or orders yet.",
            null,
            <Button
              loading={busy}
              onPress={() =>
                void run(async () => {
                  onSession(await mergeTableSession(token, session.id));
                })
              }
            >
              Merge back
            </Button>,
          )
        : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      gap: spacing.sm,
      padding: spacing.md,
      marginBottom: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 1.3, textTransform: "uppercase", color: colors.mutedForeground },
    hint: { fontSize: typography.tiny, color: colors.mutedForeground },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    action: {
      flex: 1,
      minWidth: 120,
      minHeight: 46,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.xs,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    actionText: { fontSize: typography.small, fontWeight: "700", color: colors.foreground },
    pressed: { opacity: 0.7 },
    backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    scrim: { flex: 1 },
    sheet: { maxHeight: "85%", backgroundColor: colors.card, borderTopLeftRadius: radius.xl + 10, borderTopRightRadius: radius.xl + 10, paddingTop: spacing.sm },
    grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
    sheetBody: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
    sheetTitle: { fontSize: typography.h1, fontWeight: "800", color: colors.foreground },
    sheetText: { fontSize: typography.small, color: colors.mutedForeground },
    counts: { flexDirection: "row", gap: spacing.sm },
    count: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border },
    countOn: { borderColor: colors.primary, backgroundColor: `${colors.primary}0F` },
    countText: { fontSize: typography.h1, fontWeight: "800", color: colors.foreground },
    countTextOn: { color: colors.primary },
    empty: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center", padding: spacing.md },
    search: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.input, backgroundColor: colors.background },
    searchInput: { flex: 1, fontSize: typography.body, color: colors.foreground, paddingVertical: spacing.sm },
    people: { maxHeight: 256 },
    person: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border },
    personOn: { borderColor: colors.primary, backgroundColor: `${colors.primary}0F` },
    personText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    cancel: { minHeight: 44, alignItems: "center", justifyContent: "center" },
    cancelText: { fontSize: typography.body, fontWeight: "600", color: colors.mutedForeground },
  }),
);
