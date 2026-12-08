import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SelectField } from "@/components/SelectField";
import { uniqueNames } from "@/domain/labels";
import { canSeeAllSites } from "@/domain/stockOverview";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const EDITORS = ["org_admin", "operations_manager", "site_manager", "supervisor"];

/** Who is signed in, the sites they work with and what they may change. */
export function useLabelAccess() {
  const { state, currentUser } = useSmartClean();
  const own = currentUser?.siteIds ?? [];
  const tenantWide = canSeeAllSites(currentUser?.role);
  const sites = state.sites.filter((s) => own.includes(s.id) || currentUser?.role === "org_admin");
  return { token: state.accessToken, sites, tenantWide, editor: EDITORS.includes(currentUser?.role ?? "") };
}

/** A drop-down over things with ids. */
export function ChoiceField({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: string;
  choices: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const names = uniqueNames(choices.map((c) => c.label));
  const at = choices.findIndex((c) => c.value === value);
  return (
    <SelectField
      label={label}
      value={at >= 0 ? names[at] : "Choose"}
      options={names}
      onChange={(name) => onChange(choices[names.indexOf(name)].value)}
    />
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  useThemeVersion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={[styles.icon, disabled && styles.off]}
    >
      <Ionicons name={icon} size={20} color={colors.foreground} />
    </Pressable>
  );
}

export function Row({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  useThemeVersion();
  return (
    <View style={styles.row}>
      <View style={styles.grow}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    icon: { minWidth: 40, minHeight: 40, alignItems: "center", justifyContent: "center" },
    off: { opacity: 0.3 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    grow: { flex: 1 },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
