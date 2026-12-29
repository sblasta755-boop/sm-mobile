import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getRecipes, saveRecipe, saveRecipeSettings } from "@/api/client";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { useEditsRecipes } from "@/components/TakeawayLink";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { wholeQty } from "@/domain/recipes";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";
import type { RecipeLine, RecipeSetup } from "@/types/smartclean";

const MAX_QTY = 100_000;
const message = (e: unknown) => (e instanceof Error ? e.message : "Try again.");

/** What each dish takes out of inventory when it is sold. The web app has the same screen
 * (smart-property-operations/src/src/components/table/Recipes.tsx): keep the two in step. */
export default function RecipesScreen() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const allowed = useEditsRecipes();
  const token = state.accessToken;
  const mine = currentUser?.siteIds ?? [];
  const sites = state.sites.filter((s) => mine.length === 0 || mine.includes(s.id));
  const [chosen, setChosen] = useState("");
  const siteId = chosen || sites[0]?.id;
  const [data, setData] = useState<RecipeSetup | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  // The site on screen now, so a slow answer for another one is dropped.
  const current = useRef(siteId);
  current.current = siteId;

  const load = useCallback(async () => {
    if (!token || !siteId || !allowed) return;
    try {
      const next = await getRecipes(token, siteId);
      if (current.current !== siteId) return;
      setData(next);
      setFailed(null);
    } catch (e) {
      if (current.current === siteId) setFailed(message(e));
    }
  }, [token, siteId, allowed]);

  useEffect(() => {
    setData(null);
    void load();
  }, [load]);

  const run = async (work: () => Promise<unknown>, failure: string) => {
    if (sending.current) return false;
    sending.current = true;
    setBusy(true);
    try {
      await work();
      return true;
    } catch (e) {
      appAlert(failure, message(e));
      return false;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const settings = (enabled: boolean, station?: { id: string; locationId: string | null }) =>
    run(async () => {
      setData(await saveRecipeSettings(token!, siteId!, { enabled, stations: station ? { [station.id]: station.locationId } : {} }));
    }, "Could not save");

  if (!allowed) {
    return (
      <Screen title="Recipes">
        <Text style={styles.empty}>You have not been given access to change the menu, or inventory is switched off.</Text>
      </Screen>
    );
  }

  const item = data?.items.find((i) => i.id === open);

  return (
    <Screen title="Recipes">
      {sites.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {sites.map((s) => (
            <Chip key={s.id} label={s.name} on={s.id === siteId} onPress={() => setChosen(s.id)} />
          ))}
        </ScrollView>
      ) : null}
      {!data ? (
        failed ? <Text style={styles.empty}>{failed}</Text> : <ActivityIndicator color={colors.primary} />
      ) : (
        <>
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Take stock out when sold</Text>
                <Text style={styles.hint}>A dish is marked sold out when an ingredient runs out.</Text>
              </View>
              <Switch accessibilityLabel="Take stock out when sold" value={data.enabled} disabled={busy || !data.canConfigure} onValueChange={(on) => void settings(on)} />
            </View>
            {data.stations.map((station) => (
              <View key={station.id} style={{ gap: spacing.xs }}>
                <Text style={styles.hint}>{station.name} uses</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {[{ id: null as string | null, name: "Main store" }, ...data.locations].map((l) => (
                    <Chip
                      key={l.id ?? "main"}
                      label={l.name}
                      on={station.locationId === l.id}
                      disabled={busy || !data.canConfigure}
                      onPress={() => void settings(data.enabled, { id: station.id, locationId: l.id })}
                    />
                  ))}
                </ScrollView>
              </View>
            ))}
          </Card>
          <TextInput
            style={styles.input}
            accessibilityLabel="Search dishes"
            placeholder="Search dishes"
            placeholderTextColor={colors.mutedForeground}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />
          {fuzzyFilter(data.items, query, (i) => [i.name, i.category]).map((i) => (
            <Pressable key={i.id} accessibilityRole="button" onPress={() => setOpen(i.id)} style={styles.dish}>
              <Text style={styles.title}>{i.name}</Text>
              <Text style={styles.hint}>
                {i.category} · {i.lines.length ? `${i.lines.length} ingredients` : "No recipe"}
                {i.soldOutByStock ? " · Out of stock" : ""}
              </Text>
            </Pressable>
          ))}
        </>
      )}
      {data && item && token ? (
        <Editor
          key={item.id}
          data={data}
          item={item}
          busy={busy}
          onClose={() => setOpen(null)}
          onSave={async (lines) => {
            if (await run(() => saveRecipe(token, item.id, lines), "Could not save the recipe")) {
              setOpen(null);
              await load();
            }
          }}
        />
      ) : null}
    </Screen>
  );
}

function Chip({ label, on, disabled, onPress }: { label: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on, disabled }} disabled={disabled} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Editor({
  data,
  item,
  busy,
  onClose,
  onSave,
}: {
  data: RecipeSetup;
  item: RecipeSetup["items"][number];
  busy: boolean;
  onClose: () => void;
  onSave: (lines: RecipeLine[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const [lines, setLines] = useState(() => item.lines.map((l) => ({ stockItemId: l.stockItemId, qty: String(l.qty) })));
  const [query, setQuery] = useState("");
  const byId = new Map(data.ingredients.map((i) => [i.id, i]));
  const unused = data.ingredients.filter((i) => !lines.some((l) => l.stockItemId === i.id));
  const valid = lines.every((l) => wholeQty(l.qty, MAX_QTY) !== null);

  return (
    <Modal transparent animationType="slide" onRequestClose={() => !busy && onClose()}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.row}>
            <Text style={[styles.title, { flex: 1 }]}>{item.name}</Text>
            <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} hitSlop={12}>
              <Text style={styles.link}>Close</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
            <Text style={styles.hint}>What one portion uses, in whole units of each inventory item.</Text>
            {lines.map((line) => {
              const ingredient = byId.get(line.stockItemId);
              return (
                <View key={line.stockItemId} style={styles.row}>
                  <Text style={[styles.title, { flex: 1 }]}>{ingredient?.name}</Text>
                  <TextInput
                    style={[styles.input, styles.qty]}
                    accessibilityLabel={`Quantity of ${ingredient?.name}`}
                    keyboardType="number-pad"
                    value={line.qty}
                    onChangeText={(v) => setLines(lines.map((l) => (l.stockItemId === line.stockItemId ? { ...l, qty: v.replace(/\D/g, "") } : l)))}
                  />
                  <Text style={styles.hint}>{ingredient?.unit}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${ingredient?.name}`} hitSlop={8} onPress={() => setLines(lines.filter((l) => l.stockItemId !== line.stockItemId))}>
                    <Text style={styles.link}>Remove</Text>
                  </Pressable>
                </View>
              );
            })}
            <TextInput
              style={styles.input}
              accessibilityLabel="Add an ingredient"
              placeholder="Add an ingredient"
              placeholderTextColor={colors.mutedForeground}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
            />
            {fuzzyFilter(unused, query, (i) => [i.name])
              .slice(0, 30)
              .map((i) => (
                <Pressable
                  key={i.id}
                  accessibilityRole="button"
                  style={styles.dish}
                  onPress={() => {
                    setLines([...lines, { stockItemId: i.id, qty: "" }]);
                    setQuery("");
                  }}
                >
                  <Text style={styles.title}>{i.name}</Text>
                  <Text style={styles.hint}>{i.unit}</Text>
                </Pressable>
              ))}
            {data.ingredients.length === 0 ? <Text style={styles.hint}>This site has no inventory items yet. Add them under Inventory.</Text> : null}
          </ScrollView>
          <Button loading={busy} disabled={busy || !valid} onPress={() => onSave(lines.map((l) => ({ stockItemId: l.stockItemId, qty: Number(l.qty) })))}>
            Save recipe
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chips: { gap: spacing.sm, paddingBottom: spacing.sm },
    chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    empty: { fontSize: typography.body, color: colors.mutedForeground, textAlign: "center", padding: spacing.md },
    card: { gap: spacing.sm, marginBottom: spacing.md },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
    link: { fontSize: typography.small, fontWeight: "700", color: colors.primary },
    input: { minHeight: 44, borderWidth: 1, borderColor: colors.input, borderRadius: radius.xl, paddingHorizontal: spacing.md, marginBottom: spacing.sm, fontSize: typography.body, color: colors.foreground },
    qty: { width: 80, marginBottom: 0, textAlign: "right" },
    dish: { minHeight: 48, justifyContent: "center", padding: spacing.sm, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl },
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
    sheet: { maxHeight: "85%", gap: spacing.sm, padding: spacing.md, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: colors.background },
    list: { gap: spacing.sm },
  }),
);
