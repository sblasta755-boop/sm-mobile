import { useEffect, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { confirmTableSessionBillPaid, endTableSession } from "@/api/client";
import type { TableSession, WaiterSessionEndReason } from "@/types/smartclean";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/**
 * The "End table session" sheet: a reason, a payment method when it was paid, an optional note. Used by the table
 * screen (a waiter ending their own table) and by the manager home's Tables now card (a manager closing any table),
 * so the two always behave the same. Paid goes through confirm-bill-paid; any other reason through end.
 */

const END_REASONS: { value: WaiterSessionEndReason; label: string; autoTask: boolean }[] = [
  { value: "paid", label: "Paid", autoTask: true },
  { value: "walked_out", label: "Walked out", autoTask: true },
  { value: "moved_table", label: "Moved to another table", autoTask: false },
  { value: "duplicate_or_error", label: "Duplicate / scanned by mistake", autoTask: false },
  { value: "other", label: "Other", autoTask: false },
];

const PAY_METHODS = ["cash", "card", "eft", "other"] as const;

export function EndTableSheet({
  accessToken,
  sessionId,
  tableName,
  visible,
  onClose,
  onEnded,
}: {
  accessToken: string | null;
  sessionId: string | null;
  tableName?: string;
  visible: boolean;
  onClose: () => void;
  onEnded: (row: TableSession) => void;
}) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<WaiterSessionEndReason>("paid");
  const [note, setNote] = useState("");
  const [payMethod, setPayMethod] = useState<(typeof PAY_METHODS)[number]>("cash");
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

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Card style={[styles.modalCard, { paddingBottom: spacing.xl + insets.bottom }]}>
          <Text style={styles.title}>{tableName ? `End ${tableName}` : "End table session"}</Text>
          <View style={styles.reasonList}>
            {END_REASONS.map((r) => (
              <Pressable
                key={r.value}
                accessibilityRole="button"
                style={[styles.reasonChip, reason === r.value && styles.reasonChipActive]}
                onPress={() => setReason(r.value)}
              >
                <Text style={[styles.reasonChipText, reason === r.value && styles.reasonChipTextActive]}>{r.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint}>
            {END_REASONS.find((r) => r.value === reason)?.autoTask
              ? "A cleaning task will be created automatically."
              : "No cleaning task will be created for this reason."}
          </Text>
          {reason === "paid" && (
            <View>
              <Text style={styles.hint}>How did they pay? It is printed on the guest&apos;s receipt.</Text>
              <View style={styles.reasonList}>
                {PAY_METHODS.map((method) => (
                  <Pressable
                    key={method}
                    accessibilityRole="button"
                    style={[styles.reasonChip, payMethod === method && styles.reasonChipActive]}
                    onPress={() => setPayMethod(method)}
                  >
                    <Text style={[styles.reasonChipText, payMethod === method && styles.reasonChipTextActive]}>
                      {method === "eft" ? "EFT" : method.charAt(0).toUpperCase() + method.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          <TextInput
            style={styles.noteInput}
            placeholder="Optional note"
            placeholderTextColor={colors.mutedForeground}
            value={note}
            onChangeText={setNote}
            multiline
          />
          {error && <Text style={styles.errorText}>{error}</Text>}
          <Button loading={ending} onPress={end}>
            End session
          </Button>
          <Button variant="outline" style={styles.cancelButton} onPress={onClose}>
            Cancel
          </Button>
        </Card>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    modalBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    modalCard: {
      width: "100%",
      gap: spacing.md,
      padding: spacing.lg,
      paddingBottom: spacing.xl,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderTopLeftRadius: radius.xl + 10,
      borderTopRightRadius: radius.xl + 10,
    },
    title: { fontSize: typography.h1, fontWeight: "800", color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
    reasonList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
    reasonChip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.round,
      paddingHorizontal: spacing.md,
      paddingVertical: 8,
    },
    reasonChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    reasonChipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    reasonChipTextActive: { color: colors.primaryForeground },
    noteInput: {
      borderWidth: 1,
      borderColor: colors.input,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: typography.small,
      color: colors.foreground,
      backgroundColor: colors.background,
      minHeight: 60,
      textAlignVertical: "top",
    },
    errorText: { fontSize: typography.small, color: colors.destructive },
    cancelButton: { marginTop: spacing.xs },
  }),
);
