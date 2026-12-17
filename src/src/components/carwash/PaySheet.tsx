import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Sheet } from "@/components/labels/fields";
import { payLabel } from "@/components/carwash/parts";
import type { PayMethod } from "@/domain/carWash";
import { formatMoney } from "@/domain/payment";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const ICONS = { cash: "cash-outline", card: "card-outline", eft: "business-outline" } as const;

export function PaySheet({
  methods,
  total,
  onPick,
  onClose,
}: {
  methods: PayMethod[];
  total: number;
  onPick: (method: PayMethod) => void;
  onClose: () => void;
}) {
  useThemeVersion();
  return (
    <Sheet title="Take payment" onClose={onClose}>
      <Text style={styles.total}>{formatMoney(total)}</Text>
      <View style={styles.row}>
        {methods.map((m) => (
          <Pressable key={m} accessibilityRole="button" onPress={() => onPick(m)} style={styles.tile}>
            <Ionicons name={ICONS[m]} size={24} color={colors.primary} />
            <Text style={styles.label}>{payLabel(m)}</Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    total: { fontSize: 34, fontWeight: "800", textAlign: "center", color: colors.foreground },
    row: { flexDirection: "row", gap: spacing.sm },
    tile: { flex: 1, alignItems: "center", gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
    label: { fontSize: typography.small, fontWeight: "700", color: colors.foreground },
  }),
);
