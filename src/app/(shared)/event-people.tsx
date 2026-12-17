import { useEffect, useMemo, useState } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { Checkbox } from "@/components/Checkbox";
import { SearchableList } from "@/components/SearchableList";
import { appAlert } from "@/components/Dialog";
import { listEventPeople, setEventPeople, type EventPerson } from "@/api/client";
import { roleLabel } from "@/domain/notificationInsights";
import { useCanManageEvents, useEventsOn } from "@/features/events";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** Choose which of the organisation's people work an event (`?id=`): everyone at once, or one by one. */
export default function EventPeopleScreen() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSmartClean();
  const on = useEventsOn();
  const canManage = useCanManageEvents();
  const homePath = useHomePath();
  const token = state.accessToken;
  const [people, setPeople] = useState<EventPerson[] | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token || !id) return undefined;
    let live = true;
    listEventPeople(token, id)
      .then((list) => {
        if (!live) return;
        setPeople(list);
        setChosen(new Set(list.filter((p) => p.onEvent).map((p) => p.id)));
      })
      .catch((error) => {
        appAlert("Could not load your people", error instanceof Error ? error.message : "Please try again.");
        router.back();
      });
    return () => {
      live = false;
    };
  }, [token, id]);

  const before = useMemo(() => new Set((people ?? []).filter((p) => p.onEvent).map((p) => p.id)), [people]);
  if (!on || !canManage) return <Redirect href={homePath as never} />;

  const adding = [...chosen].filter((p) => !before.has(p)).length;
  const removing = [...before].filter((p) => !chosen.has(p)).length;
  const toggle = (pid: string) =>
    setChosen((cur) => {
      const next = new Set(cur);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  // Acts on what the search shows, so "search, then select all" picks just those.
  const setMany = (ids: string[], onNow: boolean) =>
    setChosen((cur) => {
      const next = new Set(cur);
      for (const pid of ids) {
        if (onNow) next.add(pid);
        else next.delete(pid);
      }
      return next;
    });

  const save = async () => {
    if (!token || !id || saving) return;
    setSaving(true);
    try {
      await setEventPeople(token, id, [...chosen]);
      router.replace(`/event/${id}` as never);
    } catch (error) {
      appAlert("Could not save the people", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="People on the event" backTo={`/event/${id}`}>
      <Text style={styles.muted}>
        {"Choose who from your organisation works this event. They keep their own login and open the event's workspace from the event screen. Taking someone off ends their access."}
      </Text>
      {people === null ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      ) : (
        <SearchableList items={people} fields={(p) => [p.name, p.email, roleLabel(p.role)]} label="Search people">
          {(shown) => {
            const allOn = shown.length > 0 && shown.every((p) => chosen.has(p.id));
            return (
              <>
                <View style={styles.selectRow}>
                  <Text style={styles.muted}>
                    {chosen.size} of {people.length} chosen
                  </Text>
                  {shown.length > 0 && (
                    <Button variant="ghost" onPress={() => setMany(shown.map((p) => p.id), !allOn)}>
                      {allOn ? "Clear all" : "Select all"}
                    </Button>
                  )}
                </View>
                <View style={styles.list}>
                  {shown.length === 0 && <Text style={styles.muted}>No people found</Text>}
                  {shown.map((p) => (
                    <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: chosen.has(p.id) }} style={styles.row} onPress={() => toggle(p.id)}>
                      <Checkbox checked={chosen.has(p.id)} onChange={() => toggle(p.id)} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={styles.muted} numberOfLines={1}>
                          {roleLabel(p.role)} · {p.email}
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
      <Button disabled={saving || people === null || (!adding && !removing)} loading={saving} onPress={save}>
        {adding || removing ? `Save (${adding} to add, ${removing} to take off)` : "Save"}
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
    name: { fontSize: typography.body, color: colors.foreground, fontWeight: "600" },
  }),
);
