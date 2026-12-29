import { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getReservationSettings, saveReservationSettings } from "@/api/client";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { TableSwitchList } from "@/components/TableSwitchList";
import type { ReservationTableSetting } from "@/domain/reservations";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

/** Which of a site's tables guests may book, without going through every booking setting. */
export function BookableTablesSheet({
  token,
  siteId,
  onClose,
  onSaved,
}: {
  token: string;
  siteId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const [tables, setTables] = useState<ReservationTableSetting[] | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getReservationSettings(token, siteId)
      .then((s) => setTables(s.tables))
      .catch((e) => setError(message(e)));
  }, [token, siteId]);

  const save = async () => {
    if (saving || !tables) return;
    setSaving(true);
    try {
      // Read again so rules changed elsewhere in the meantime are not put back.
      const fresh = await getReservationSettings(token, siteId);
      const chosen = new Map(tables.map((t) => [t.id, t.bookable]));
      await saveReservationSettings(token, siteId, {
        onlineEnabled: fresh.onlineEnabled,
        config: fresh.config,
        tables: fresh.tables.map(({ id, bookable, capacity, minParty }) => ({
          id,
          bookable: chosen.get(id) ?? bookable,
          capacity,
          minParty,
        })),
      });
      onSaved();
    } catch (e) {
      appAlert("Could not save", message(e));
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]}>
          <Text style={styles.title}>Tables guests can book</Text>
          <Text style={styles.muted}>
            Switched-off tables cannot be picked online. Staff can still seat people at them, and
            bookings already made stay.
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}>
            {tables ? (
              <TableSwitchList tables={tables} onChange={setTables} />
            ) : (
              <Text style={styles.muted}>{error || "Loading..."}</Text>
            )}
          </ScrollView>
          <Button loading={saving} disabled={saving || !tables?.length} onPress={save}>
            Save
          </Button>
          <Button variant="ghost" onPress={onClose}>
            Cancel
          </Button>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.4)" },
    sheet: {
      maxHeight: "88%",
      gap: spacing.sm,
      padding: spacing.md,
      backgroundColor: colors.card,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
    },
    scroll: { flexGrow: 0, flexShrink: 1 },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
