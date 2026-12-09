import { useEffect, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { confirmTableSessionBillPaid, endTableSession } from "@/api/client";
import type { TableSession, WaiterSessionEndReason } from "@/types/smartclean";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/**
 * The "End table" sheet: how the table ended, the payment method when it was paid, an optional note. Used by the
 * table screen (a waiter ending their own table) and by every place a manager closes one, so they always behave
 * the same. Paid goes through confirm-bill-paid; any other reason through end.
 *
 * The web app has the same dialog (smart-property-operations/src/src/components/smartclean/tables/
 * EndTableSheet.tsx): the wording, order and layout match, so keep the two in step.
 */

type Glyph = keyof typeof Ionicons.glyphMap;

const REASONS: { value: WaiterSessionEndReason; label: string; hint: string; icon: Glyph; cleaning: boolean }[] = [
  { value: "paid", label: "Paid", hint: "The guest settled the bill", icon: "wallet-outline", cleaning: true },
  { value: "walked_out", label: "Walked out", hint: "Left without paying", icon: "exit-outline", cleaning: true },
  { value: "moved_table", label: "Moved to another table", hint: "The party changed tables", icon: "swap-horizontal-outline", cleaning: false },
  { value: "duplicate_or_error", label: "Scanned by mistake", hint: "Opened in error, or a duplicate", icon: "copy-outline", cleaning: false },
  { value: "other", label: "Other", hint: "Something else. A note helps", icon: "ellipsis-horizontal", cleaning: false },
];

const PAY_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "eft", label: "EFT" },
  { value: "other", label: "Other" },
] as const;

export function EndTableSheet({
  accessToken,
  sessionId,
  tableName,
  servedBy,
  byManagement = false,
  visible,
  onClose,
  onEnded,
}: {
  accessToken: string | null;
  sessionId: string | null;
  tableName?: string;
  /** The waiter serving the table, named in the management notice. */
  servedBy?: string | null;
  /** True when management is closing a table somebody else serves: it is recorded as such. */
  byManagement?: boolean;
  visible: boolean;
  onClose: () => void;
  onEnded: (row: TableSession) => void;
}) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<WaiterSessionEndReason>("paid");
  const [note, setNote] = useState("");
  const [payMethod, setPayMethod] = useState<(typeof PAY_METHODS)[number]["value"]>("cash");
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A fresh sheet for each table.
  useEffect(() => {
    if (visible) {
      setReason("paid");
      setNote("");
      setPayMethod("cash");
      setError(null);
    }
  }, [visible, sessionId]);

  const end = async () => {
    if (!accessToken || !sessionId) return;
    setEnding(true);
    setError(null);
    try {
      const row =
        reason === "paid"
          ? await confirmTableSessionBillPaid(accessToken, sessionId, note || undefined, payMethod)
          : await endTableSession(accessToken, sessionId, { reason, note: note || undefined });
      onEnded(row);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to end table");
    } finally {
      setEnding(false);
    }
  };

  const chosen = REASONS.find((r) => r.value === reason)!;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.scrim} accessibilityLabel="Close" onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: spacing.lg + insets.bottom }]}>
          <View style={styles.grabber} />
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <View style={styles.header}>
              <View style={styles.headerIcon}>
                <Ionicons name="stop-circle-outline" size={26} color={colors.destructive} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {tableName ? `End ${tableName}` : "End this table"}
                </Text>
              </View>
            </View>

            {byManagement ? (
              <View style={styles.notice}>
                <Ionicons name="eye-outline" size={16} color={colors.mutedForeground} style={{ marginTop: 1 }} />
                <Text style={styles.noticeText}>
                  {servedBy ? `Served by ${servedBy}. ` : ""}Closing it here is recorded as closed by management.
                </Text>
              </View>
            ) : null}

            <Text style={styles.eyebrow}>How did it end</Text>
            <View style={styles.reasons} accessibilityRole="radiogroup">
              {REASONS.map((r) => {
                const on = reason === r.value;
                return (
                  <Pressable
                    key={r.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={r.label}
                    onPress={() => setReason(r.value)}
                    style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && styles.pressed]}
                  >
                    <View style={[styles.rowIcon, on && styles.rowIconOn]}>
                      <Ionicons name={r.icon} size={18} color={on ? colors.primaryForeground : colors.mutedForeground} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowLabel}>{r.label}</Text>
                      <Text style={styles.rowHint}>{r.hint}</Text>
                    </View>
                    <View style={[styles.radio, on && styles.radioOn]}>
                      {on ? <Ionicons name="checkmark" size={13} color={colors.primaryForeground} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {reason === "paid" ? (
              <View>
                <Text style={styles.eyebrow}>Payment method</Text>
                <View style={styles.segments} accessibilityRole="radiogroup">
                  {PAY_METHODS.map((m) => {
                    const on = payMethod === m.value;
                    return (
                      <Pressable
                        key={m.value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={m.label}
                        onPress={() => setPayMethod(m.value)}
                        style={[styles.segment, on && styles.segmentOn]}
                      >
                        <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{m.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.footnote}>Printed on the guest&apos;s receipt.</Text>
              </View>
            ) : null}

            <View style={styles.cleaning}>
              <Ionicons name="sparkles-outline" size={16} color={colors.mutedForeground} />
              <Text style={styles.footnote}>
                {chosen.cleaning ? "A cleaning task is created for this table." : "No cleaning task is created for this."}
              </Text>
            </View>

            <TextInput
              style={styles.noteInput}
              placeholder="Add a note (optional)"
              placeholderTextColor={colors.mutedForeground}
              accessibilityLabel="Note"
              value={note}
              onChangeText={setNote}
              multiline
            />

            {error ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {error}
              </Text>
            ) : null}

            <View style={styles.actions}>
              <Button variant="destructive" loading={ending} onPress={end}>
                End table
              </Button>
              <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    scrim: { flex: 1 },
    sheet: {
      maxHeight: "92%",
      backgroundColor: colors.card,
      borderTopLeftRadius: radius.xl + 10,
      borderTopRightRadius: radius.xl + 10,
      paddingTop: spacing.sm,
    },
    grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.xs },
    body: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
    header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    headerIcon: {
      width: 48,
      height: 48,
      borderRadius: radius.xl,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: `${colors.destructive}1A`,
    },
    title: { fontSize: typography.h1, fontWeight: "800", color: colors.foreground, textTransform: "capitalize" },
    notice: {
      flexDirection: "row",
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.muted,
    },
    noticeText: { flex: 1, fontSize: typography.tiny, color: colors.mutedForeground },
    eyebrow: {
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1.3,
      textTransform: "uppercase",
      color: colors.mutedForeground,
      marginBottom: -spacing.xs,
    },
    reasons: { gap: spacing.sm },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      minHeight: 56,
      padding: 10,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    rowOn: { borderColor: colors.primary, backgroundColor: `${colors.primary}0F` },
    rowIcon: { width: 36, height: 36, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.muted },
    rowIconOn: { backgroundColor: colors.primary },
    rowLabel: { fontSize: typography.small, fontWeight: "700", color: colors.foreground },
    rowHint: { fontSize: typography.tiny, color: colors.mutedForeground },
    radio: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.input,
      alignItems: "center",
      justifyContent: "center",
    },
    radioOn: { borderColor: colors.primary, backgroundColor: colors.primary },
    segments: { flexDirection: "row", gap: 4, padding: 4, borderRadius: radius.xl, backgroundColor: colors.muted, marginTop: spacing.sm },
    segment: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.lg },
    segmentOn: { backgroundColor: colors.card, ...StyleSheet.flatten({ shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 }) },
    segmentText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    segmentTextOn: { color: colors.foreground },
    footnote: { fontSize: typography.tiny, color: colors.mutedForeground, marginTop: spacing.xs },
    cleaning: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    noteInput: {
      borderWidth: 1,
      borderColor: colors.input,
      borderRadius: radius.xl,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: typography.small,
      color: colors.foreground,
      backgroundColor: colors.background,
      minHeight: 72,
      textAlignVertical: "top",
    },
    errorText: { fontSize: typography.small, color: colors.destructive },
    actions: { gap: spacing.xs },
    cancel: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.xl },
    cancelText: { fontSize: typography.body, fontWeight: "600", color: colors.mutedForeground },
    pressed: { opacity: 0.7 },
  }),
);
