import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { createStaffGroup, deleteStaffGroup, listBookablePeople, listStaffGroups, updateStaffGroup } from "@/api/client";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { nameList, type StaffGroup } from "@/domain/staffGroups";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

type Person = { id: string; name: string; role: string };
type Editing = { id: string | null; name: string; userIds: string[] };

const MAX_GROUP = 10;

/** The groups at a site: people who work together, so booking one books the others. */
export function StaffGroups({ siteId }: { siteId: string }) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [groups, setGroups] = useState<StaffGroup[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [query, setQuery] = useState("");
  const [groupQuery, setGroupQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token || !siteId) return;
    try {
      const [rows, staff] = await Promise.all([listStaffGroups(token, siteId), listBookablePeople(token, siteId, "all")]);
      setGroups(rows);
      setPeople(staff);
    } catch {
      setGroups([]);
    }
  }, [token, siteId]);
  useEffect(() => {
    setGroups(null);
    setEditing(null);
    void load();
  }, [load]);

  const inAnother = useMemo(
    () => new Set((groups ?? []).filter((g) => g.id !== editing?.id).flatMap((g) => g.members.map((m) => m.id))),
    [groups, editing?.id],
  );
  const shownPeople = fuzzyFilter(people.filter((p) => !inAnother.has(p.id)), query, (p: Person) => [p.name, p.role.replace(/_/g, " ")]);
  const shownGroups = fuzzyFilter(groups ?? [], groupQuery, (g: StaffGroup) => [g.name, ...g.members.map((m) => m.name)]);
  const chosen = editing?.userIds.filter((id) => people.some((p) => p.id === id)) ?? [];

  const open = (next: Editing) => {
    setQuery("");
    setEditing(next);
  };
  const toggle = (id: string) =>
    setEditing((e) => {
      if (!e) return e;
      if (e.userIds.includes(id)) return { ...e, userIds: e.userIds.filter((x) => x !== id) };
      return chosen.length >= MAX_GROUP ? e : { ...e, userIds: [...e.userIds, id] };
    });

  const save = async () => {
    if (!token || !editing) return;
    setBusy(true);
    try {
      const input = { name: editing.name, userIds: editing.userIds };
      if (editing.id) await updateStaffGroup(token, editing.id, input);
      else await createStaffGroup(token, { siteId, ...input });
      await load();
      setEditing(null);
    } catch (error) {
      appAlert("Could not save the group", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const ungroup = async (group: StaffGroup) => {
    if (!token) return;
    setBusy(true);
    try {
      await deleteStaffGroup(token, group.id);
      await load();
    } catch (error) {
      appAlert("Could not ungroup them", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const confirmUngroup = (group: StaffGroup) =>
    appAlert("Ungroup these people?", `${nameList(group.members.map((m) => m.name))} will be booked separately from now on. Bookings already made stay.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Ungroup", style: "destructive", onPress: () => void ungroup(group) },
    ]);

  return (
    <Card style={styles.section}>
      <View style={styles.head}>
        <Ionicons name="people-outline" size={18} color={colors.primary} />
        <Text style={styles.title}>Staff groups at this site</Text>
      </View>
      <Text style={styles.muted}>People in a group work together: book one and the others are booked for the same days and hours.</Text>
      {groups === null && <ActivityIndicator color={colors.primary} />}
      {groups !== null && groups.length === 0 && <Text style={styles.muted}>No groups yet.</Text>}
      {(groups?.length ?? 0) > 5 && (
        <TextInput style={styles.input} value={groupQuery} onChangeText={setGroupQuery} placeholder="Find a group or person" placeholderTextColor={colors.mutedForeground} accessibilityLabel="Find a group or person" />
      )}
      {(groups?.length ?? 0) > 0 && (
        <ScrollView style={styles.groups} nestedScrollEnabled>
          {shownGroups.map((g) => {
            const names = nameList(g.members.map((m) => m.name));
            return (
              <View key={g.id} style={styles.row}>
                <View style={styles.flex}>
                  {g.name ? <Text style={styles.name}>{g.name}</Text> : null}
                  <Text style={styles.text}>{names}</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Change group ${g.name || names}`} style={styles.icon} onPress={() => open({ id: g.id, name: g.name, userIds: g.members.map((m) => m.id) })}>
                  <Ionicons name="pencil-outline" size={20} color={colors.foreground} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Ungroup ${g.name || names}`} style={styles.icon} disabled={busy} onPress={() => confirmUngroup(g)}>
                  <Ionicons name="trash-outline" size={20} color={colors.destructive} />
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      )}
      <Button variant="outline" disabled={groups === null} onPress={() => open({ id: null, name: "", userIds: [] })}>
        New group
      </Button>

      {editing && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setEditing(null)}>
          <View style={styles.backdrop}>
            <View style={[styles.sheet, { paddingBottom: spacing.lg + insets.bottom }]}>
              <Text style={styles.title}>{editing.id ? "Change group" : "New group"}</Text>
              <TextInput style={styles.input} value={editing.name} onChangeText={(name) => setEditing({ ...editing, name })} maxLength={80} placeholder="Group name (optional)" placeholderTextColor={colors.mutedForeground} accessibilityLabel="Group name" />
              <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Find a person or role" placeholderTextColor={colors.mutedForeground} accessibilityLabel="Find a person or role" />
              <Text style={styles.muted}>
                {chosen.length} chosen. A group has 2 to {MAX_GROUP} people.
              </Text>
              <ScrollView style={styles.people} keyboardShouldPersistTaps="handled">
                {shownPeople.map((p) => {
                  const on = editing.userIds.includes(p.id);
                  return (
                    <Pressable key={p.id} style={styles.row} onPress={() => toggle(p.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                      <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? colors.primary : colors.mutedForeground} />
                      <Text style={[styles.text, styles.flex]}>{p.name}</Text>
                      <Text style={styles.role}>{p.role.replace(/_/g, " ")}</Text>
                    </Pressable>
                  );
                })}
                {shownPeople.length === 0 && <Text style={styles.muted}>No one to add.</Text>}
              </ScrollView>
              <Button disabled={busy || chosen.length < 2} onPress={() => void save()}>
                {busy ? "Saving" : "Save group"}
              </Button>
              <Button variant="outline" disabled={busy} onPress={() => setEditing(null)}>
                Cancel
              </Button>
            </View>
          </View>
        </Modal>
      )}
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    section: { padding: spacing.lg, gap: spacing.md },
    head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    title: { fontSize: typography.h2, fontWeight: "600", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    text: { fontSize: typography.body, color: colors.foreground },
    name: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    role: { fontSize: typography.small, color: colors.mutedForeground, textTransform: "capitalize" },
    groups: { maxHeight: 260 },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 48, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: spacing.xs },
    flex: { flex: 1 },
    icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: colors.overlay },
    sheet: { maxHeight: "85%", backgroundColor: colors.background, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
    people: { flexShrink: 1 },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.card, color: colors.foreground, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: 16, minHeight: 44 },
  }),
);
