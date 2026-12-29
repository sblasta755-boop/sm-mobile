import { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getWasteOptions, logWaste } from "@/api/client";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { wholeQty } from "@/domain/recipes";
import { newClientToken } from "@/features/staffCart";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";
import type { WasteOptions } from "@/types/smartclean";

const REASON_NAMES: Record<string, string> = {
  damaged: "Damaged",
  expired: "Expired",
  spilled: "Spilled",
  lost: "Lost",
  contaminated: "Contaminated",
  other: "Other",
};

type Site = { id: string; name: string; options: WasteOptions };

/** "Log waste" above the prep list, at sites where recipes take stock and this person may write it off. */
export function PrepWaste() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const [sites, setSites] = useState<Site[]>([]);
  const [open, setOpen] = useState<Site | null>(null);
  const mine = currentUser?.siteIds?.length ? currentUser.siteIds : state.sites.map((s) => s.id);
  const key = mine.join(",");

  useEffect(() => {
    if (!token || !key) return;
    let live = true;
    void Promise.all(
      key.split(",").map((id) =>
        getWasteOptions(token, id).then(
          (options) => (options.enabled ? { id, name: state.sites.find((s) => s.id === id)?.name ?? id, options } : null),
          () => null,
        ),
      ),
    ).then((found) => live && setSites(found.filter((s): s is Site => s !== null)));
    return () => {
      live = false;
    };
    // The names are only labels; asking again when they change is not worth it.
  }, [token, key]);

  return (
    <>
      {sites.map((site) => (
        <View key={site.id} style={styles.open}>
          <Button variant="outline" onPress={() => setOpen(site)}>
            {sites.length > 1 ? `Log waste: ${site.name}` : "Log waste"}
          </Button>
        </View>
      ))}
      {open && token ? <WasteSheet token={token} site={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function WasteSheet({ token, site, onClose }: { token: string; site: Site; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<{ kind: "dish" | "stock"; id: string; name: string; unit: string } | null>(null);
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  // One token per thing being written off, so sending it again cannot count it twice.
  const clientToken = useMemo(newClientToken, [picked?.id, qty, reason]);
  const { options } = site;
  const choices = [
    ...options.dishes.map((d) => ({ kind: "dish" as const, id: d.id, name: d.name, unit: "portions" })),
    ...options.ingredients.map((i) => ({ kind: "stock" as const, id: i.id, name: i.name, unit: i.unit })),
  ];
  const amount = wholeQty(qty, 1000);

  const send = async () => {
    if (sending.current || !picked || !amount || !reason) return;
    sending.current = true;
    setBusy(true);
    try {
      await logWaste(token, site.id, {
        menuItemId: picked.kind === "dish" ? picked.id : null,
        stockItemId: picked.kind === "stock" ? picked.id : null,
        qty: amount,
        reason,
        clientToken,
      });
      onClose();
      appAlert("Written off", `${amount} ${picked.unit} ${picked.name}`);
    } catch (error) {
      appAlert("Could not log it", error instanceof Error ? error.message : "Try again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={() => !busy && onClose()}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.header}>
            <Text style={styles.heading}>Log waste</Text>
            <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} hitSlop={12}>
              <Text style={styles.link}>Close</Text>
            </Pressable>
          </View>
          {!picked ? (
            <>
              <TextInput
                style={styles.input}
                accessibilityLabel="Search dishes and ingredients"
                placeholder="Search dishes and ingredients"
                placeholderTextColor={colors.mutedForeground}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
              />
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
                {fuzzyFilter(choices, query, (c) => [c.name]).map((c) => (
                  <Pressable key={`${c.kind}:${c.id}`} accessibilityRole="button" onPress={() => setPicked(c)} style={styles.choice}>
                    <Text style={styles.choiceName}>{c.name}</Text>
                    <Text style={styles.hint}>{c.unit}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
              <Button variant="outline" onPress={() => setPicked(null)}>{`${picked.name}: change`}</Button>
              <Text style={styles.hint}>How much ({picked.unit})</Text>
              <TextInput
                style={styles.input}
                accessibilityLabel="Quantity"
                keyboardType="number-pad"
                value={qty}
                onChangeText={(v) => setQty(v.replace(/\D/g, ""))}
              />
              <View style={styles.reasons}>
                {options.reasons.map((r) => (
                  <Pressable
                    key={r}
                    accessibilityRole="button"
                    accessibilityState={{ selected: reason === r }}
                    onPress={() => setReason(r)}
                    style={[styles.reason, reason === r && styles.reasonOn]}
                  >
                    <Text style={[styles.reasonText, reason === r && styles.reasonTextOn]}>{REASON_NAMES[r] ?? r}</Text>
                  </Pressable>
                ))}
              </View>
              <Button loading={busy} disabled={busy || !amount || !reason} onPress={() => void send()}>
                Log waste
              </Button>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    open: { marginBottom: spacing.sm },
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
    sheet: { maxHeight: "85%", gap: spacing.sm, padding: spacing.md, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: colors.background },
    header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    heading: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    link: { fontSize: typography.body, fontWeight: "700", color: colors.primary },
    input: { minHeight: 44, borderWidth: 1, borderColor: colors.input, borderRadius: radius.xl, paddingHorizontal: spacing.md, fontSize: typography.body, color: colors.foreground },
    list: { gap: spacing.sm },
    choice: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl },
    choiceName: { flex: 1, fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
    reasons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    reason: { minHeight: 40, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
    reasonOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    reasonText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    reasonTextOn: { color: colors.primaryForeground },
  }),
);
