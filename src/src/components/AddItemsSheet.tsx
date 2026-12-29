import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { addTableItems, getAddItemsMenu, thumbUrl, type ItemsBody } from "@/api/client";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { isUnreachable } from "@/domain/orderQueue";
import { menuOrSaved } from "@/features/orderQueue";
import {
  addButtonLabel,
  addToCart,
  cartCount,
  cartTotal,
  missingChoice,
  newClientToken,
  orderable,
  setQty,
  setTiming,
  TIMINGS,
  timingOf,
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
  load,
  submit,
  title = "Add items",
  description,
  askName = false,
  saveForLater,
}: {
  token: string;
  /** Not needed when `load` and `submit` are given (takeaway orders). */
  sessionId?: string;
  load?: () => Promise<AddItemsMenu>;
  /** Resolves to `{ queued: true }` when it was only saved on the phone. */
  submit?: (body: ItemsBody) => Promise<unknown>;
  /** Without `submit`: keeps the order on the phone when there is no connection. */
  saveForLater?: (body: ItemsBody) => Promise<void>;
  title?: string;
  description?: string;
  /** Ask who a takeaway order is for. */
  askName?: boolean;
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
  const { width } = useWindowDimensions();
  const columns = width >= 1000 ? 4 : width >= 640 ? 3 : 2;
  const [category, setCategory] = useState<string | null>(null);
  // The basket outlives the sheet: closing it to look at the table loses nothing.
  const [cart, setCart] = useState<CartLine[]>([]);
  const [guestId, setGuestId] = useState<string | null>(null);
  const [rush, setRush] = useState(false);
  const [name, setName] = useState("");
  const [picking, setPicking] = useState<Item | null>(null);
  // The dot that drops into the basket: where the finger last was, and where the basket button is.
  const [drop, setDrop] = useState<Drop | null>(null);
  const touch = useRef({ x: 0, y: 0 });
  const sheetRoot = useRef<View>(null);
  const basketButton = useRef<View>(null);
  const toss = async () => {
    if (await AccessibilityInfo.isReduceMotionEnabled()) return;
    const from = { ...touch.current };
    // After the next frame: the basket button may only just have appeared (leaving an item's page).
    requestAnimationFrame(() =>
      sheetRoot.current?.measureInWindow((rootX, rootY) =>
        basketButton.current?.measureInWindow((x, y, width, height) =>
          setDrop({ key: Date.now(), x0: from.x - rootX, y0: from.y - rootY, x1: x - rootX + width / 2, y1: y - rootY + height / 2 }),
        ),
      ),
    );
  };
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  // A changed basket is a new order; the same one sent again is not.
  const basketToken = useMemo(() => newClientToken(), [cart, guestId, rush, name]);

  useEffect(() => {
    if (!visible) return;
    setFailed(null);
    setQuery("");
    setCategory(null);
    setPicking(null);
    // Without a connection a waiter can still order from the menu seen last.
    (load ? load() : menuOrSaved(`menu:${sessionId}`, () => getAddItemsMenu(token, sessionId!), isUnreachable))
      .then((next) => {
        setMenu(next);
        setGuestId((id) => (next.guests.some((g) => g.id === id) ? id : null));
      })
      .catch((e) => setFailed(e instanceof Error ? e.message : "Could not load the menu."));
    // `load` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const add = (item: Item, qty = 1, optionIds: string[] = [], note = "") => {
    setCart((current) => addToCart(current, item, qty, optionIds, note, maxQty));
    void toss();
  };

  const close = () => {
    if (!sending) onClose();
  };

  const send = async () => {
    if (inFlight.current || cart.length === 0) return;
    inFlight.current = true;
    setSending(true);
    try {
      const body: ItemsBody = {
        clientToken: basketToken,
        lines: toOrderLines(cart),
        guestId: guestId ?? undefined,
        ...(rush ? { rush } : {}),
        ...(askName ? { name: name.trim() } : {}),
      };
      let result: unknown;
      try {
        result = await (submit ? submit(body) : addTableItems(token, sessionId!, body));
      } catch (e) {
        if (submit || !saveForLater || !isUnreachable(e)) throw e;
        await saveForLater(body);
        result = { queued: true };
      }
      if ((result as { queued?: boolean } | undefined)?.queued) {
        appAlert("Saved on this phone", "Not sent to the kitchen yet.");
      }
      setCart([]);
      setRush(false);
      setName("");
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

  const tile = (id: string | null, label: string) => {
    const on = category === id;
    const count = menu!.items.filter((i) => !id || i.categoryId === id).length;
    return (
      <Pressable
        key={id ?? "all"}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        onPress={() => setCategory(id)}
        style={[styles.category, on && styles.tileOn]}
      >
        <Text style={[styles.itemName, on && { color: colors.primary }]}>{label}</Text>
        <Text style={styles.muted}>{count} items</Text>
      </Pressable>
    );
  };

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
      <View
        ref={sheetRoot}
        collapsable={false}
        style={{ flex: 1 }}
        onTouchStart={(e) => (touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
      >
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.scrim} accessibilityLabel="Close" onPress={close} />
        <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.muted}>{description ?? `${tableName ? `For ${tableName}. ` : ""}They go straight onto the bill.`}</Text>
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
                {tile(null, "All")}
                {menu.categories.map((c) => tile(c.id, c.name))}
              </ScrollView>

              <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
                {sections.length === 0 ? (
                  <Text style={[styles.muted, styles.empty]}>{query.trim() ? `Nothing matches "${query.trim()}".` : "Nothing on the menu here."}</Text>
                ) : null}
                {sections.map((section) => (
                  <View key={section.id}>
                    <Text style={styles.eyebrow}>{section.name}</Text>
                    <View style={styles.grid}>
                    {section.items.map((item) => {
                      const can = orderable(item);
                      const inCart = cart.filter((l) => l.itemId === item.id).reduce((n, l) => n + l.qty, 0);
                      const image = thumbUrl(item.imagePath ?? undefined, 320);
                      return (
                        <View key={item.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
                          <View style={[styles.tile, inCart > 0 && styles.tileOn, !can && styles.off]}>
                            <Pressable
                              style={{ flex: 1 }}
                              disabled={!can}
                              accessibilityRole="button"
                              accessibilityLabel={`${item.name}, choose options or add a note`}
                              onPress={() => setPicking(item)}
                            >
                              <View style={styles.picture}>
                                {image ? (
                                  <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                                ) : (
                                  <Ionicons name="restaurant-outline" size={26} color={colors.mutedForeground} />
                                )}
                              </View>
                              <Text style={styles.itemName} numberOfLines={2}>
                                {item.name}
                              </Text>
                              {can ? null : <Text style={styles.muted}>{unavailableNote(item)}</Text>}
                            </Pressable>
                            <View style={styles.tileFoot}>
                              <Text style={styles.price}>{price(item.priceMinor)}</Text>
                              {step(`Add ${item.name}`, "add", () => (item.options.length ? setPicking(item) : add(item)), !can)}
                            </View>
                            {inCart > 0 ? <Text style={styles.badge}>{inCart}</Text> : null}
                          </View>
                        </View>
                      );
                    })}
                    </View>
                  </View>
                ))}
              </ScrollView>

              <View style={styles.footer}>
                {cart.length > 0 ? (
                  <ScrollView style={styles.basket} keyboardShouldPersistTaps="handled">
                    {cart.map((line) => (
                      <View key={line.key}>
                      <View style={styles.basketRow}>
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
                      {!askName ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled" accessibilityRole="radiogroup">
                          {TIMINGS.map(([value, label]) => chip(value || "now", label, timingOf(line) === value, () => setCart((c) => setTiming(c, line.key, value)), "radio"))}
                        </ScrollView>
                      ) : null}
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
                {askName ? (
                  <TextInput
                    style={styles.name}
                    accessibilityLabel="Name on the order"
                    placeholder="Name on the order (optional)"
                    placeholderTextColor={colors.mutedForeground}
                    maxLength={120}
                    value={name}
                    onChangeText={setName}
                  />
                ) : null}
                {cart.length > 0 ? <View style={{ flexDirection: "row" }}>{chip("rush", rush ? "Rush: yes" : "Rush this order", rush, () => setRush((v) => !v))}</View> : null}
                <View ref={basketButton} collapsable={false}>
                  <Button loading={sending} disabled={cart.length === 0} onPress={() => void send()}>
                    {addButtonLabel(cartCount(cart), price(cartTotal(cart)))}
                  </Button>
                </View>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
      {drop ? <FlyDot key={drop.key} drop={drop} onDone={() => setDrop(null)} /> : null}
      </View>
    </Modal>
  );
}

type Drop = { key: number; x0: number; y0: number; x1: number; y1: number };

/** A dot that rises a little from the tapped button and falls into the basket, as on the guest's menu. */
function FlyDot({ drop, onDone }: { drop: Drop; onDone: () => void }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 650, easing: Easing.bezier(0.3, 0, 0.5, 1), useNativeDriver: true }).start(onDone);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once; a new drop is a new dot
  }, []);
  const rise = Math.min(60, Math.abs(drop.y1 - drop.y0) / 3);
  const half = 11;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: half * 2,
        height: half * 2,
        borderRadius: half,
        backgroundColor: colors.primary,
        transform: [
          { translateX: progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [drop.x0 - half, drop.x0 + (drop.x1 - drop.x0) * 0.35 - half, drop.x1 - half] }) },
          { translateY: progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [drop.y0 - half, drop.y0 - rise - half, drop.y1 - half] }) },
          { scale: progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1.15, 0.3] }) },
        ],
      }}
    />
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
  const image = thumbUrl(item.imagePath ?? undefined, 640);
  const extras = item.options
    .flatMap((g) => g.choices)
    .reduce((n, c) => n + (c.id && picked.includes(c.id) ? (c.priceMinor ?? 0) : 0), 0);

  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.pickerBody} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
          <Ionicons name="arrow-back" size={18} color={colors.foreground} />
          <Text style={styles.itemName}>Back to the menu</Text>
        </Pressable>
        {image ? <Image source={{ uri: image }} style={styles.hero} resizeMode="cover" /> : null}
        <View style={styles.heroRow}>
          <Text style={[styles.title, { flex: 1 }]}>{item.name}</Text>
          <Text style={styles.heroPrice}>{price(item.priceMinor)}</Text>
        </View>
        {item.description ? <Text style={styles.muted}>{item.description}</Text> : null}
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
          <Text style={styles.pickCount}>{qty}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="More" disabled={qty >= maxQty} onPress={() => setCount(qty + 1)} style={[styles.step, qty >= maxQty && styles.off]}>
            <Ionicons name="add" size={18} color={colors.foreground} />
          </Pressable>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button disabled={!!missing} onPress={() => onAdd(qty, picked, note)}>
          {missing ? `Choose: ${missing.name}` : `Add to basket  ${price((item.priceMinor + extras) * qty)}`}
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
    badge: { position: "absolute", top: spacing.md, right: spacing.md, minWidth: 26, height: 26, borderRadius: 13, overflow: "hidden", textAlign: "center", lineHeight: 26, fontSize: typography.tiny, fontWeight: "800", backgroundColor: colors.primary, color: colors.primaryForeground },
    category: { minWidth: 96, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card },
    grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -spacing.xs },
    cell: { padding: spacing.xs },
    tile: { flex: 1, gap: spacing.xs, padding: spacing.sm, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card },
    tileOn: { borderColor: colors.primary },
    picture: { aspectRatio: 4 / 3, alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: radius.xl, backgroundColor: colors.muted, marginBottom: spacing.xs },
    tileFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
    price: { fontSize: typography.small, fontWeight: "800", color: colors.foreground },
    hero: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.xl + 6, backgroundColor: colors.muted },
    heroRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
    heroPrice: { fontSize: typography.h2, fontWeight: "800", color: colors.primary },
    step: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
    off: { opacity: 0.45 },
    pressed: { opacity: 0.7 },
    footer: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    basket: { maxHeight: 180, flexGrow: 0 },
    name: { minHeight: 44, borderWidth: 1, borderColor: colors.input, borderRadius: radius.xl, paddingHorizontal: spacing.md, fontSize: typography.body, color: colors.foreground },
    basketRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 3 },
    count: { minWidth: 24, textAlign: "center", fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    pickCount: { minWidth: 48, textAlign: "center", fontSize: typography.title, fontWeight: "800", color: colors.foreground },
    pickerBody: { gap: spacing.md, paddingBottom: spacing.md },
    back: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 36 },
    choice: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border },
    choiceOn: { borderColor: colors.primary, backgroundColor: `${colors.primary}0F` },
    note: { minHeight: 64, textAlignVertical: "top", borderWidth: 1, borderColor: colors.input, borderRadius: radius.xl, padding: spacing.md, fontSize: typography.small, color: colors.foreground },
    qtyRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.lg },
  }),
);
