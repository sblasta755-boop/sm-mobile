import { useEffect, useState } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { Checkbox } from "@/components/Checkbox";
import { SearchableList } from "@/components/SearchableList";
import { appAlert } from "@/components/Dialog";
import { bringSitesIntoEvent, listEventOrgSites, type EventOrgSite } from "@/api/client";
import { broughtInSummary } from "@/domain/events";
import { useCanManageEvents, useEventsOn } from "@/features/events";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** Bring sites the organisation already has into an event (`?id=`), so a venue is not set up twice. */
export default function EventSitesScreen() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSmartClean();
  const on = useEventsOn();
  const canManage = useCanManageEvents();
  const homePath = useHomePath();
  const token = state.accessToken;
  const [sites, setSites] = useState<EventOrgSite[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token || !id) return undefined;
    let live = true;
    listEventOrgSites(token, id)
      .then((list) => live && setSites(list))
      .catch((error) => {
        appAlert("Could not load your sites", error instanceof Error ? error.message : "Please try again.");
        router.back();
      });
    return () => {
      live = false;
    };
  }, [token, id]);

  if (!on || !canManage) return <Redirect href={homePath as never} />;

  const toggle = (sid: string) =>
    setChosen((cur) => {
      const next = new Set(cur);
      if (next.has(sid)) next.delete(sid);
      else next.add(sid);
      return next;
    });
  const setMany = (ids: string[], onNow: boolean) =>
    setChosen((cur) => {
      const next = new Set(cur);
      for (const sid of ids) {
        if (onNow) next.add(sid);
        else next.delete(sid);
      }
      return next;
    });

  const save = async () => {
    if (!token || !id || saving || chosen.size === 0) return;
    setSaving(true);
    try {
      const tally = await bringSitesIntoEvent(token, id, [...chosen]);
      appAlert("Sites brought in", broughtInSummary(tally));
      router.replace(`/event/${id}` as never);
    } catch (error) {
      appAlert("Could not bring the sites in", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="Sites for the event" backTo={`/event/${id}`}>
      <Text style={styles.muted}>
        Holding the event at a place you already run? Bring it in with its rooms, tables, floor layout, checklists, stock items (at zero), menus and table-service settings. The event gets its own copy; your site is not changed. Printed QR codes keep working: while the event is live they go to the event.
      </Text>
      {sites === null ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      ) : (
        <SearchableList items={sites} fields={(s) => [s.name, s.address]} label="Search sites">
          {(shown) => {
            const open = shown.filter((s) => !s.inEvent);
            const allOn = open.length > 0 && open.every((s) => chosen.has(s.id));
            return (
              <>
                <View style={styles.selectRow}>
                  <Text style={styles.muted}>
                    {chosen.size} chosen · {sites.filter((s) => s.inEvent).length} already in
                  </Text>
                  {open.length > 0 && (
                    <Button variant="ghost" onPress={() => setMany(open.map((s) => s.id), !allOn)}>
                      {allOn ? "Clear all" : "Select all"}
                    </Button>
                  )}
                </View>
                <View style={styles.list}>
                  {shown.length === 0 && <Text style={styles.muted}>No sites found</Text>}
                  {shown.map((s) => (
                    <Pressable
                      key={s.id}
                      disabled={s.inEvent}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: s.inEvent || chosen.has(s.id), disabled: s.inEvent }}
                      style={[styles.row, s.inEvent ? styles.rowDone : null]}
                      onPress={() => toggle(s.id)}
                    >
                      {s.inEvent ? (
                        <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                      ) : (
                        <Checkbox checked={chosen.has(s.id)} onChange={() => toggle(s.id)} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name} numberOfLines={1}>
                          {s.name}
                        </Text>
                        <Text style={styles.muted} numberOfLines={1}>
                          {s.inEvent ? "Already in the event" : `${s.rooms} room${s.rooms === 1 ? "" : "s"} and tables${s.address ? ` · ${s.address}` : ""}`}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </>
            );
          }}
        </SearchableList>
      )}
      <Button disabled={saving || chosen.size === 0} loading={saving} onPress={save}>
        {chosen.size ? `Bring in ${chosen.size} site${chosen.size === 1 ? "" : "s"}` : "Bring in"}
      </Button>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    selectRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
    list: { gap: 2 },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
    rowDone: { opacity: 0.7 },
    name: { fontSize: typography.body, color: colors.foreground, fontWeight: "600" },
  }),
);
