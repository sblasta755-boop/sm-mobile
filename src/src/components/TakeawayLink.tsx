import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { usePrep } from "@/components/usePrep";
import { useMenuAccess } from "@/features/menuAccess";
import { useModules } from "@/features/modules";
import { useStaffRole } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** Whether this person takes orders: table staff and managers, where the point of sale is switched on. */
export function useTakesTakeaway(): boolean {
  const { state, currentUser } = useSmartClean();
  const staffRole = useStaffRole();
  const modules = useModules();
  if (!currentUser || !state.tenant?.tableServiceEnabled || !modules.has("pos")) return false;
  return Boolean(staffRole?.features.tables) || ["org_admin", "operations_manager", "site_manager", "supervisor"].includes(currentUser.role);
}

/** Drawers and day reports are a manager's job. */
export function useManagesCash(): boolean {
  const { currentUser } = useSmartClean();
  const takes = useTakesTakeaway();
  return takes && ["org_admin", "operations_manager", "site_manager", "supervisor"].includes(currentUser!.role);
}

/** Whether this person may set up recipes: they may change menu items, and the site keeps inventory. */
export function useEditsRecipes(): boolean {
  const { state } = useSmartClean();
  const modules = useModules();
  const access = useMenuAccess();
  return Boolean(state.tenant?.tableServiceEnabled) && modules.has("stock") && access.grants.items;
}

type Shortcut = { path: string; icon: keyof typeof Ionicons.glyphMap; label: string; name: string; badge?: number };

/**
 * The ways into the orders and till screens from a home screen, as one row of buttons. Each shows only to
 * the people who can use it: prep to those with a station, cash up to managers, recipes to those who set them up.
 */
export function OrderShortcuts() {
  useThemeVersion();
  const { state } = useSmartClean();
  const takes = useTakesTakeaway();
  const cash = useManagesCash();
  const recipes = useEditsRecipes();
  // A venue that takes food with its bookings cooks too, with or without table service.
  const { data } = usePrep(
    Boolean(state.tenant?.tableServiceEnabled || state.subscription?.modules?.includes("reservations")),
  );
  const waiting = data?.tickets.length ?? 0;
  const items: Shortcut[] = [];
  if (data?.stations.length) items.push({ path: "/prep", icon: "restaurant-outline", label: "Prep", name: `Prep orders, ${waiting} waiting`, badge: waiting });
  if (takes) {
    items.push({ path: "/takeaway", icon: "bag-handle-outline", label: "Takeaway", name: "Takeaway orders" });
    items.push({ path: "/bills", icon: "receipt-outline", label: "Bills", name: "Bills" });
  }
  if (cash) items.push({ path: "/cash", icon: "cash-outline", label: "Cash up", name: "Cash up" });
  if (recipes) items.push({ path: "/recipes", icon: "book-outline", label: "Recipes", name: "Recipes" });
  if (items.length === 0) return null;
  return (
    <View style={styles.bar}>
      {items.map((item) => (
        <Pressable
          key={item.path}
          accessibilityRole="button"
          accessibilityLabel={item.name}
          onPress={() => router.push(item.path as never)}
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        >
          <View style={styles.icon}>
            <Ionicons name={item.icon} size={22} color={colors.primary} />
            {item.badge ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{item.badge > 99 ? "99+" : item.badge}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: { flexDirection: "row", padding: spacing.xs, marginBottom: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    item: { flex: 1, alignItems: "center", gap: 6, paddingVertical: 10, paddingHorizontal: 2, borderRadius: radius.lg },
    pressed: { backgroundColor: colors.muted },
    icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: colors.muted },
    badge: { position: "absolute", top: -4, right: -4, minWidth: 20, height: 20, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderRadius: radius.round, backgroundColor: colors.destructive },
    badgeText: { fontSize: 11, fontWeight: "700", color: colors.white },
    label: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
  }),
);
