import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { addTableItems, getAddItemsMenu } from "@/api/client";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import {
  addButtonLabel,
  addToCart,
  cartCount,
  cartTotal,
  missingChoice,
  newClientToken,
  orderable,
  setQty,
  toOrderLines,
  toggleChoice,
  unavailableNote,
  type CartLine,
} from "@/features/staffCart";
import type { AddItemsMenu } from "@/types/smartclean";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

type Item = AddItemsMenu["items"][number];

/**
 * A waiter picking items for the table they serve, for guests who order out loud or never scan. They go straight
 * onto the bill. The web app has the same sheet (smart-property-operations/src/src/components/table/
 * AddItemsSheet.tsx): keep the wording and order in step.
 */
export function AddItemsSheet({
  token,
  sessionId,
  tableName,
  money,
  visible,
  onClose,
  onAdded,
}: {
  token: string;
  sessionId: string;
  tableName?: string;
  money: (minor: number, currency: string) => string;
  visible: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState<AddItemsMenu | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  // The basket outlives the sheet: closing it to look at the table loses nothing.
  const [cart, setCart] = useState<CartLine[]>([]);
  const [guestId, setGuestId] = useState<string | null>(null);
  const [picking, setPicking] = useState<Item | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  // A changed basket is a new order; the same one sent again is not.
  const basketToken = useMemo(() => newClientToken(), [cart, guestId]);

  useEffect(() => {
    if (!visible) return;
    setFailed(null);
    setQuery("");
    setCategory(null);
    setPicking(null);
    getAddItemsMenu(token, sessionId)
      .then((next) => {
        setMenu(next);
        setGuestId((id) => (next.guests.some((g) => g.id === id) ? id : null));
      })
      .catch((e) => setFailed(e instanceof Error ? e.message : "Could not load the menu."));
  }, [visible, token, sessionId]);

  const price = (n: number) => money(n, menu?.money.currency ?? "ZAR");
  const maxQty = menu?.maxQty ?? 99;

  const sections = useMemo(() => {
    if (!menu) return [];
    // A search looks through the whole menu, whichever category is showing.
    const found = query.trim() ? fuzzyFilter(menu.items, query, (i) => [i.name, i.description]) : menu.items;
    return menu.categories
      .filter((c) => query.trim() || !category || c.id === category)
      .map((c) => ({ ...c, items: found.filter((i) => i.categoryId === c.id) }))
      .filter((c) => c.items.length > 0);
  }, [menu, query, category]);

  const add = (item: Item, qty = 1, optionIds: string[] = [], note = "") =>
    setCart((current) => addToCart(current, item, qty, optionIds, note, maxQty));

  const close = () => {
    if (!sending) onClose();
  };

  const send = async () => {
    if (inFlight.current || cart.length === 0) return;
    inFlight.current = true;
    setSending(true);
    try {
      await addTableItems(token, sessionId, { clientToken: basketToken, lines: toOrderLines(cart), guestId: guestId ?? undefined });
      setCart([]);
      setGuestId(null);
      onAdded();
      onClose();
    } catch (e) {
      appAlert("Could not add them", e instanceof Error ? e.message : "Try again.");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const chip = (key: string, label: string, on: boolean, onPress: () => void, role: "button" | "radio" = "button") => (
    <Pressable
      key={key}
      accessibilityRole={role}
      accessibilityState={role === "radio" ? { checked: on } : { selected: on }}
      disabled={sending}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );

  const step = (label: string, icon: "add" | "remove", onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || sending}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.step, (disabled || sending) && styles.off, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={18} color={colors.foreground} />
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => (picking ? setPicking(null) : close())}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.scrim} accessibilityLabel="Close" onPress={close} />
        <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Add items</Text>
              <Text style={styles.muted}>{tableName ? `For ${tableName}. ` : ""}They go straight onto the bill.</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close add items" onPress={close} hitSlop={8} style={styles.step}>
              <Ionicons name="close" size={20} color={colors.foreground} />
            </Pressable>
          </View>

          {failed ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {failed}
            </Text>
          ) : !menu ? (
            <ActivityIndicator color={colors.primary} style={{ padding: spacing.xl }} />
          ) : picking ? (
            <ItemPicker
              key={picking.id}
              item={picking}
              price={price}
              maxQty={maxQty}
              onBack={() => setPicking(null)}
              onAdd={(qty, optionIds, note) => {
                add(picking, qty, optionIds, note);
                setPicking(null);
              }}
            />
          ) : (
            <>
              <View style={styles.search}>
                <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
                <TextInput
                  style={styles.searchInput}
                  accessibilityLabel="Search the menu"
                  placeholder="Search the menu"
                  placeholderTextColor={colors.mutedForeground}
                  value={query}
                  onChangeText={setQuery}
                  autoCorrect={false}
                  returnKeyType="search"
                />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
                {chip("all", "All", !category, () => setCategory(null))}
                {menu.categories.map((c) => chip(c.id, c.name, category === c.id, () => setCategory(c.id)))}
              </ScrollView>

              <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
                {sections.length === 0 ? (
                  <Text style={[styles.muted, styles.empty]}>{query.trim() ? `Nothing matches "${query.trim()}".` : "Nothing on the menu here."}</Text>
                ) : null}
                {sections.map((section) => (
                  <View key={section.id}>
                    <Text style={styles.eyebrow}>{section.name}</Text>
                    {section.items.map((item) => {
                      const can = orderable(item);
                      const inCart = cart.filter((l) => l.itemId === item.id).reduce((n, l) => n + l.qty, 0);
                      return (
                        <View key={item.id} style={[styles.itemRow, !can && styles.off]}>
                          <Pressable
                            style={{ flex: 1 }}
                            disabled={!can}
                            accessibilityRole="button"
                            accessibilityLabel={`${item.name}, choose options or add a note`}
                            onPress={() => setPicking(item)}
                          >
                            <Text style={styles.itemName}>{item.name}</Text>
                            <Text style={styles.muted}>
                              {price(item.priceMinor)}
                              {can ? "" : ` - ${unavailableNote(item)}`}
                            </Text>
                          </Pressable>
                          {inCart > 0 ? <Text style={styles.badge}>{inCart}</Text> : null}
                          {step(`Add ${item.name}`, "add", () => (item.options.length ? setPicking(item) : add(item)), !can)}
                        </View>
                      );
                    })}
                  </View>
                ))}
              </ScrollView>

              <View style={styles.footer}>
                {cart.length > 0 ? (
                  <ScrollView style={styles.basket} keyboardShouldPersistTaps="handled">
                    {cart.map((line) => (
                      <View key={line.key} style={styles.basketRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemName}>{line.name}</Text>
                          {line.optionNames.length > 0 || line.note ? (
                            <Text style={styles.muted} numberOfLines={1}>
                              {[...line.optionNames, line.note].filter(Boolean).join(", ")}
                            </Text>
                          ) : null}
                        </View>
                        {step(`One fewer ${line.name}`, "remove", () => setCart((c) => setQty(c, line.key, line.qty - 1, maxQty)))}
                        <Text style={styles.count}>{line.qty}</Text>
                        {step(`One more ${line.name}`, "add", () => setCart((c) => setQty(c, line.key, line.qty + 1, maxQty)), line.qty >= maxQty)}
                      </View>
                    ))}
                  </ScrollView>
                ) : null}
                {menu.guests.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chips} accessibilityRole="radiogroup">
                    <Text style={styles.muted}>For</Text>
                    {chip("table", "Whole table", guestId === null, () => setGuestId(null), "radio")}
                    {menu.guests.map((g) => chip(g.id, g.name, guestId === g.id, () => setGuestId(g.id), "radio"))}
                  </ScrollView>
                ) : null}
                <Button loading={sending} disabled={cart.length === 0} onPress={() => void send()}>
                  {addButtonLabel(cartCount(cart), price(cartTotal(cart)))}
                </Button>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** One item's choices, quantity and note. */
function ItemPicker({
  item,
  price,
  maxQty,
  onBack,
  onAdd,
}: {
  item: Item;
  price: (n: number) => string;
  maxQty: number;
  onBack: () => void;
  onAdd: (qty: number, optionIds: string[], note: string) => void;
}) {
  const [qty, setCount] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const missing = missingChoice(item, picked);

  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.pickerBody} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
          <Ionicons name="arrow-back" size={18} color={colors.foreground} />
          <Text style={styles.itemName}>Back to the menu</Text>
        </Pressable>
        <Text style={styles.title}>{item.name}</Text>
        {item.options.map((group) => (
          <View key={group.name} style={{ gap: spacing.xs }}>
            <Text style={styles.eyebrow}>
              {group.name}
              {group.required ? " (required)" : ""}
            </Text>
            {group.choices.map((choice) => {
              const on = !!choice.id && picked.includes(choice.id);
              return (
                <Pressable
                  key={choice.id ?? choice.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => choice.id && setPicked((p) => toggleChoice(group, p, choice.id as string))}
                  style={[styles.choice, on && styles.choiceOn]}
                >
                  <Text style={[styles.itemName, { flex: 1 }]}>{choice.name}</Text>
                  {choice.priceMinor ? <Text style={styles.muted}>+ {price(choice.priceMinor)}</Text> : null}
                  {on ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        <TextInput
          style={styles.note}
          accessibilityLabel="Note"
          placeholder="Note (e.g. no onion)"
          placeholderTextColor={colors.mutedForeground}
          maxLength={200}
          value={note}
          onChangeText={setNote}
          multiline
        />
        <View style={styles.qtyRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fewer" disabled={qty <= 1} onPress={() => setCount(qty - 1)} style={[styles.step, qty <= 1 && styles.off]}>
            <Ionicons name="remove" size={18} color={colors.foreground} />
          </Pressable>
          <Text style={styles.count}>{qty}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="More" disabled={qty >= maxQty} onPress={() => setCount(qty + 1)} style={[styles.step, qty >= maxQty && styles.off]}>
            <Ionicons name="add" size={18} color={colors.foreground} />
          </Pressable>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button disabled={!!missing} onPress={() => onAdd(qty, picked, note)}>
          {missing ? `Choose: ${missing.name}` : "Add to basket"}
        </Button>
      </View>
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    scrim: { flex: 1 },
    sheet: {
      height: "88%",
      backgroundColor: colors.card,
      borderTopLeftRadius: radius.xl + 10,
      borderTopRightRadius: radius.xl + 10,
      paddingTop: spacing.md,
      paddingHorizontal: spacing.lg,
      gap: spacing.sm,
    },
    header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    title: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
    muted: { fontSize: typography.tiny, color: colors.mutedForeground },
    error: { fontSize: typography.small, color: colors.destructive, paddingVertical: spacing.lg },
    empty: { textAlign: "center", paddingVertical: spacing.xl },
    search: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.input,
      backgroundColor: colors.background,
    },
    searchInput: { flex: 1, fontSize: typography.body, color: colors.foreground, paddingVertical: spacing.sm },
    chipRow: { flexGrow: 0 },
    chips: { gap: spacing.sm, alignItems: "center" },
    chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 1.3, textTransform: "uppercase", color: colors.mutedForeground, paddingTop: spacing.sm },
    itemRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    itemName: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    badge: { fontSize: typography.tiny, fontWeight: "800", color: colors.primary },
    step: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
    off: { opacity: 0.45 },
    pressed: { opacity: 0.7 },
    footer: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    basket: { maxHeight: 132, flexGrow: 0 },
    basketRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 3 },
    count: { minWidth: 24, textAlign: "center", fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    pickerBody: { gap: spacing.md, paddingBottom: spacing.md },
    back: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 36 },
    choice: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border },
    choiceOn: { borderColor: colors.primary, backgroundColor: `${colors.primary}0F` },
    note: { minHeight: 64, textAlignVertical: "top", borderWidth: 1, borderColor: colors.input, borderRadius: radius.xl, padding: spacing.md, fontSize: typography.small, color: colors.foreground },
    qtyRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.lg },
  }),
);
