import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import type { EntryPaymentMethod } from "@/api/client";
import { METHOD_LABEL, formatMoney, toMinor, type EntryDraft } from "@/domain/payment";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const METHODS: EntryPaymentMethod[] = ["card", "cash", "eft"];

/**
 * A game's entry fee and what players must give to enter. There is no card gateway: players say how they mean to
 * pay, the instructions and optional pay link tell them how, and staff confirm payment on the game's screen.
 */
export function EntryFields({ value, onChange }: { value: EntryDraft; onChange: (next: EntryDraft) => void }) {
  useThemeVersion();
  const set = (part: Partial<EntryDraft>) => onChange({ ...value, ...part });
  const fee = toMinor(value.fee);
  const toggleMethod = (m: EntryPaymentMethod) => {
    const on = !value.methods.includes(m);
    const methods = METHODS.filter((x) => (x === m ? on : value.methods.includes(x)));
    set({ methods, recommended: value.recommended !== "none" && !methods.includes(value.recommended) ? "none" : value.recommended });
  };
  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.stack}>
      <View style={styles.box}>
        <View style={styles.row}>
          <Text style={[styles.title, styles.grow]}>Charge an entry fee</Text>
          <Switch value={value.charge} onValueChange={(charge) => set({ charge })} accessibilityLabel="Charge an entry fee" />
        </View>
        {value.charge && (
          <>
            <View style={styles.field}>
              <Text style={styles.label}>Fee per player (rand)</Text>
              <TextInput value={value.fee} onChangeText={(fee) => set({ fee })} keyboardType="decimal-pad" placeholder="50" placeholderTextColor={colors.mutedForeground} style={styles.input} accessibilityLabel="Fee per player" />
              {fee ? <Text style={styles.muted}>{formatMoney(fee)} each</Text> : null}
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Ways players can pay</Text>
              <View style={styles.chips}>{METHODS.map((m) => chip(METHOD_LABEL[m], value.methods.includes(m), () => toggleMethod(m)))}</View>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Recommended way</Text>
              <View style={styles.chips}>
                {chip("None", value.recommended === "none", () => set({ recommended: "none" }))}
                {value.methods.map((m) => chip(METHOD_LABEL[m], value.recommended === m, () => set({ recommended: m })))}
              </View>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>How to pay (shown to players)</Text>
              <TextInput value={value.instructions} onChangeText={(instructions) => set({ instructions })} multiline maxLength={300} style={[styles.input, styles.multi]} accessibilityLabel="How to pay" placeholder="Pay at the bar before the game, or send an EFT to ..." placeholderTextColor={colors.mutedForeground} />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Online pay link (optional)</Text>
              <TextInput value={value.link} onChangeText={(link) => set({ link })} autoCapitalize="none" keyboardType="url" placeholder="https://..." placeholderTextColor={colors.mutedForeground} style={styles.input} accessibilityLabel="Online pay link" />
              <Text style={styles.muted}>A payment page you already use. You still mark each entry paid.</Text>
            </View>
            <View style={styles.row}>
              <Text style={[styles.body, styles.grow]}>Everyone must have paid to start</Text>
              <Switch value={value.requirePaidToStart} onValueChange={(requirePaidToStart) => set({ requirePaidToStart })} accessibilityLabel="Everyone must have paid to start" />
            </View>
          </>
        )}
      </View>

      <View style={styles.box}>
        <Text style={styles.title}>What players must give</Text>
        <View style={styles.row}>
          <Text style={[styles.body, styles.grow]}>Name and surname</Text>
          <Switch value={value.fullName} onValueChange={(fullName) => set({ fullName })} accessibilityLabel="Ask for name and surname" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Cellphone number</Text>
          <View style={styles.chips}>
            {chip("Not asked", value.phone === "off", () => set({ phone: "off" }))}
            {chip("Asked, not required", value.phone === "optional", () => set({ phone: "optional" }))}
            {chip("Required", value.phone === "required", () => set({ phone: "required" }))}
          </View>
        </View>
        <Text style={styles.muted}>Players already on file are only asked for what is missing.</Text>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    box: { gap: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md },
    field: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    body: { fontSize: typography.body, color: colors.foreground },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.card, color: colors.foreground, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    multi: { minHeight: 80, textAlignVertical: "top" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.body, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
