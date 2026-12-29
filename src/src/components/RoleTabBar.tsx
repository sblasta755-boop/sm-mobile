import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHasCapability, useHasModule } from "@/features/modules";
import { resolveStaffRole } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import {
  useMaintenanceOn,
  useMaintenancePayments,
} from "@/features/maintenance";
import {
  colors,
  sizes,
  spacing,
  typography,
  themedStyles,
  useThemeVersion,
} from "@/theme";

/**
 * The bottom navigation, for screens that live outside any role's tab group.
 *
 * Every role has its own tab bar (app/(app), (supervise), (manage), (audit),
 * (platform) - their layouts). A task, an inspection, notifications and the
 * other screens in app/(shared)/ are reached from all of them, so they open
 * above the tab groups and would lose the bar. This draws the same bar for the
 * signed-in role under those screens, so navigation is always one tap away and
 * the content never runs under the phone's own system buttons (the bar pads
 * itself by the bottom safe-area inset).
 *
 * It mirrors each group's tab list. If a role gains a tab in its layout, add
 * it here too.
 */
export type RoleTab = {
  label: string;
  to: string;
  icon: keyof typeof Ionicons.glyphMap;
  primary?: boolean;
  badge?: number;
};
type Tab = RoleTab;

/** The signed-in role's tabs, in bar order. Also read by the guided tour, so it walks exactly what the bar shows. */
export function useRoleTabs(): Tab[] {
  const { currentUser, state } = useSmartClean();
  const hasCorrectiveActions = useHasModule("corrective_actions");
  const hasInspections = useHasModule("inspections");
  const hasQr = useHasCapability("qr_codes");
  const maintenanceOn = useMaintenanceOn();
  const maintenancePayments = useMaintenancePayments();
  const role = currentUser?.role;

  if (!currentUser) return [];

  let tabs: Tab[];
  switch (role) {
    case "system_admin":
      tabs = [
        { label: "Overview", to: "/platform-dashboard", icon: "grid" },
        { label: "Clients", to: "/platform-organisations", icon: "business" },
        { label: "Onboard", to: "/platform-onboard", icon: "qr-code" },
        {
          label: "Approvals",
          to: "/platform-approvals",
          icon: "shield-checkmark",
        },
        { label: "Profile", to: "/platform-profile", icon: "person" },
      ];
      break;
    case "org_admin":
    case "operations_manager":
    case "site_manager":
      tabs = [
        { label: "Overview", to: "/manage-home", icon: "grid" },
        { label: "Team", to: "/manage-team", icon: "people" },
        // Maintenance takes Add staff's place when it is on (see app/(manage)/_layout.tsx).
        ...(maintenanceOn
          ? [
              {
                label: "Maintenance",
                to: "/manage-maintenance",
                icon: "construct",
                badge: maintenancePayments,
              } as Tab,
            ]
          : currentUser.canOnboardStaff !== false
            ? [
                {
                  label: "Add staff",
                  to: "/manage-add-staff",
                  icon: "person-add",
                } as Tab,
              ]
            : []),
        ...(currentUser.canOnboardStaff !== false
          ? [
              {
                label: "Approvals",
                to: "/manage-approvals",
                icon: "shield-checkmark",
              } as Tab,
            ]
          : []),
        { label: "Profile", to: "/manage-profile", icon: "person" },
      ];
      break;
    case "supervisor":
      tabs = [
        { label: "Today", to: "/supervise-home", icon: "today" },
        ...(hasInspections
          ? [
              {
                label: "Inspections",
                to: "/supervise-inspections",
                icon: "clipboard",
              } as Tab,
            ]
          : []),
        ...(hasCorrectiveActions
          ? [
              {
                label: "Actions",
                to: "/supervise-actions",
                icon: "checkbox",
              } as Tab,
            ]
          : []),
        { label: "Profile", to: "/supervise-profile", icon: "person" },
      ];
      break;
    case "client_auditor":
      tabs = [
        { label: "Overview", to: "/audit-home", icon: "analytics" },
        ...(hasInspections
          ? [{ label: "Quality", to: "/audit-quality", icon: "ribbon" } as Tab]
          : []),
        { label: "Profile", to: "/audit-profile", icon: "person" },
      ];
      break;
    default: {
      const staffRole = resolveStaffRole(state.staffRoles, role);
      const hasTables =
        !!staffRole?.features.tables && !!state.tenant?.tableServiceEnabled;
      // With no Tables tab, the front of house gets its bookings here.
      const hasBookings =
        !!staffRole?.features.tables &&
        !state.tenant?.tableServiceEnabled &&
        !!state.subscription?.modules?.includes("reservations");
      const hasCarWash =
        !!staffRole?.features.carWash &&
        !staffRole.features.tables &&
        !!state.subscription?.modules?.includes("car_wash");
      const hasDelivery =
        !!staffRole?.features.delivery &&
        !staffRole.features.tables &&
        !!state.subscription?.modules?.includes("delivery");
      tabs = [
        { label: "Home", to: "/home", icon: "home" },
        { label: "Shifts", to: "/shifts", icon: "calendar" },
        ...(hasQr
          ? [{ label: "Scan", to: "/scan", icon: "scan", primary: true } as Tab]
          : []),
        ...(hasTables
          ? [{ label: "Tables", to: "/tables", icon: "restaurant" } as Tab]
          : []),
        ...(hasBookings
          ? [{ label: "Bookings", to: "/reservations", icon: "calendar-number" } as Tab]
          : []),
        ...(hasCarWash
          ? [{ label: "Car wash", to: "/wash", icon: "car" } as Tab]
          : []),
        ...(hasDelivery
          ? [{ label: "Deliveries", to: "/delivery", icon: "bicycle" } as Tab]
          : []),
        ...(hasCorrectiveActions && staffRole?.features.actionsTab !== false && !hasCarWash && !hasDelivery
          ? [
              {
                label: "Actions",
                to: "/corrective-actions",
                icon: "checkbox",
              } as Tab,
            ]
          : []),
        { label: "Profile", to: "/profile", icon: "person" },
      ];
    }
  }
  return tabs;
}

export function RoleTabBar() {
  useThemeVersion();
  const { currentUser } = useSmartClean();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const tabs = useRoleTabs();

  if (!currentUser) return null;

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          height: sizes.bottomNavHeight + insets.bottom,
          paddingBottom: insets.bottom + spacing.xs,
        },
      ]}
    >
      {tabs.map((tab) => {
        const active = pathname === tab.to;
        return (
          <Pressable
            key={tab.to}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
            // navigate (not push): jump to the tab root rather than stacking a copy.
            onPress={() => router.navigate(tab.to as never)}
            style={styles.tab}
          >
            {tab.primary ? (
              <View style={styles.primary}>
                <Ionicons
                  name={tab.icon}
                  size={24}
                  color={colors.primaryForeground}
                />
              </View>
            ) : (
              <>
                <View>
                  <Ionicons
                    name={tab.icon}
                    size={22}
                    color={active ? colors.primary : colors.mutedForeground}
                  />
                  {tab.badge ? (
                    <View
                      style={styles.badge}
                      accessibilityLabel={`${tab.badge} to pay`}
                    >
                      <Text style={styles.badgeText}>
                        {tab.badge > 99 ? "99+" : tab.badge}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  style={[styles.label, active && styles.labelActive]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "flex-start",
      paddingTop: spacing.xs,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
    },
    tab: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      paddingTop: 4,
    },
    label: {
      fontSize: typography.tiny,
      fontWeight: "600",
      color: colors.mutedForeground,
    },
    labelActive: { color: colors.primary },
    badge: {
      position: "absolute",
      top: -4,
      right: -10,
      minWidth: 16,
      height: 16,
      paddingHorizontal: 4,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.destructive,
    },
    badgeText: { fontSize: 10, fontWeight: "800", color: "#ffffff" },
    primary: {
      marginTop: -20,
      width: 52,
      height: 52,
      borderRadius: 26,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primary,
      shadowColor: "#000",
      shadowOpacity: 0.25,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
  }),
);
