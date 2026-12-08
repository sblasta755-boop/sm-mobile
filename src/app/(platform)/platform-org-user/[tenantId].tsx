import { SearchableList } from "@/components/SearchableList";
import { useCallback, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { SelectField } from "@/components/SelectField";
import { StatusBadge } from "@/components/StatusBadge";
import { appAlert } from "@/components/Dialog";
import { useSmartClean } from "@/features/store";
import { orgToken } from "@/features/orgSession";
import {
  deleteUser,
  inviteStaff,
  listOrganisationUsers,
  listUserRecords,
  loadBackendBootstrap,
  unlockUser,
  updateSite,
  updateUser,
  type OrganisationUser,
} from "@/api/client";
import { STATE_INFO, formatWhen, initialsOf, roleLabel, userState } from "@/features/orgUsers";
import { siteOwnerIds } from "@/domain/teamGroups";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** What an organisation administrator may assign, as on the web Users page. Field-staff roles come from the organisation. */
const MANAGEMENT_ROLES = [
  { key: "supervisor", label: "Supervisor" },
  { key: "site_manager", label: "Site manager" },
  { key: "operations_manager", label: "Operations manager" },
  { key: "client_auditor", label: "Client auditor" },
  { key: "org_admin", label: "Org admin" },
];

type EditSite = { id: string; name: string; ownerIds: string[] };
type EditState = {
  record: Record<string, unknown>;
  roles: { key: string; label: string }[];
  sites: EditSite[];
  /** Sites this person owned when the editor opened, so the save can release the ones no longer ticked. */
  ownedBefore: string[];
  ownerNames: Record<string, string>;
  roleKey: string;
  /** Single-site roles. */
  siteId: string;
  /** Operations managers own several sites. */
  ownedIds: string[];
  status: string;
};

const needsSingleSite = (role: string) => role !== "org_admin" && role !== "operations_manager";

/**
 * Adds or removes one operations manager from a site's owners (a site can have several): the only place that link is
 * stored. `current` is the site's owners now, so the others are kept.
 */
const setSiteOwner = (t: string, siteId: string, current: string[], userId: string, owns: boolean) =>
  updateSite(t, siteId, {
    geofence: { ownerIds: owns ? Array.from(new Set([...current, userId])) : current.filter((id) => id !== userId) },
  });

/**
 * One person in an organisation, for the platform operator. What is shown comes from the read-only roster. Changing
 * anything acts inside the organisation as its administrator (see features/orgSession.ts), so it is audited under the
 * operator's own name; that session is only opened when an action is taken.
 */
export default function PlatformOrganisationUser() {
  useThemeVersion();
  const { tenantId, userId } = useLocalSearchParams<{ tenantId: string; userId: string }>();
  const { state } = useSmartClean();
  const [user, setUser] = useState<OrganisationUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!state.accessToken || !tenantId) return;
    try {
      const list = await listOrganisationUsers(state.accessToken, tenantId);
      const found = list.find((u) => u.id === userId) ?? null;
      setUser(found);
      setError(found ? null : "This person is no longer in the organisation.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this person");
    }
  }, [state.accessToken, tenantId, userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const token = () => orgToken(state.accessToken!, tenantId!);
  const backToList = () => router.replace({ pathname: "/platform-org-users/[tenantId]", params: { tenantId: tenantId! } });

  async function rawRecord(t: string): Promise<Record<string, unknown>> {
    const all = await listUserRecords(t);
    const found = all.find((r) => String(r.id) === userId);
    if (!found) throw new Error("Could not find this person's record.");
    return found;
  }

  async function act(key: string, failure: string, work: () => Promise<void>) {
    setBusy(key);
    try {
      await work();
      await load();
    } catch (err) {
      appAlert(failure, err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function openEdit() {
    if (!user) return;
    await act("edit", "Could not open the editor", async () => {
      const t = await token();
      const [record, bootstrap] = await Promise.all([rawRecord(t), loadBackendBootstrap(t)]);
      const role = String(record.role ?? user.role);
      const tableService = !!bootstrap.tenants?.[0]?.tableServiceEnabled;
      const roles = [
        ...(bootstrap.staffRoles ?? [])
          .filter((r) => !r.features?.tables || tableService)
          .map((r) => ({ key: r.key, label: r.label })),
        ...MANAGEMENT_ROLES,
      ];
      if (!roles.some((r) => r.key === role)) roles.push({ key: role, label: roleLabel(role) });
      const siteIds = Array.isArray(record.siteIds) ? (record.siteIds as string[]) : [];
      const sites = (bootstrap.sites ?? []).map((x) => ({
        id: x.id,
        name: x.name,
        ownerIds: siteOwnerIds(x as unknown as { ownerId?: string | null; ownerIds?: string[] }),
      }));
      const owned = sites.filter((x) => x.ownerIds.includes(user.id)).map((x) => x.id);
      const names: Record<string, string> = {};
      for (const r of await listUserRecords(t)) names[String(r.id)] = String(r.displayName ?? r.name ?? "");
      setEdit({
        record,
        roles,
        sites,
        ownedBefore: owned,
        ownerNames: names,
        roleKey: role,
        siteId: siteIds[0] ?? "",
        ownedIds: role === "operations_manager" ? owned : [],
        status: String(record.status ?? user.status),
      });
    });
  }

  // Moving between "owns sites" (operations manager) and "works at one site" swaps which field holds their sites, so
  // the incoming picker starts from what they already have rather than blank.
  function changeRole(roleKey: string) {
    if (!edit || !user) return;
    let { siteId, ownedIds } = edit;
    if (roleKey === "operations_manager" && edit.roleKey !== "operations_manager") {
      const carried = (Array.isArray(edit.record.siteIds) ? (edit.record.siteIds as string[]) : []).filter((id) => {
        const site = edit.sites.find((x) => x.id === id);
        return Boolean(site);
      });
      ownedIds = Array.from(new Set([...edit.ownedBefore, ...carried]));
    } else if (edit.roleKey === "operations_manager" && roleKey !== "operations_manager") {
      const first = Array.isArray(edit.record.siteIds) ? (edit.record.siteIds as string[])[0] : undefined;
      siteId = siteId || edit.ownedBefore[0] || first || "";
    }
    setEdit({ ...edit, roleKey, siteId, ownedIds });
  }

  async function saveEdit() {
    if (!edit || !user) return;
    const single = needsSingleSite(edit.roleKey);
    if (single && !edit.siteId) {
      appAlert("Choose a site", "This role works at one site.");
      return;
    }
    setSaving(true);
    try {
      const t = await token();
      // The backend replaces the whole record, so everything not changed here is sent back as it was.
      await updateUser(t, user.id, {
        ...edit.record,
        role: edit.roleKey,
        status: edit.status,
        // Operations managers and org admins hold no single-site assignment.
        siteIds: single ? [edit.siteId] : [],
      });
      // Site ownership follows the role: an operations manager's ticks are written to the sites; anyone else owns none.
      const after = edit.roleKey === "operations_manager" ? edit.ownedIds : [];
      let ownershipFailed = false;
      try {
        const ownersOf = (id: string) => edit.sites.find((x) => x.id === id)?.ownerIds ?? [];
        for (const id of after.filter((id) => !edit.ownedBefore.includes(id))) await setSiteOwner(t, id, ownersOf(id), user.id, true);
        for (const id of edit.ownedBefore.filter((id) => !after.includes(id))) await setSiteOwner(t, id, ownersOf(id), user.id, false);
      } catch {
        ownershipFailed = true;
      }
      setEdit(null);
      await load();
      if (ownershipFailed) {
        appAlert("Saved, but not their sites", `${user.name}'s role was saved, but updating their sites failed. Open Edit to check them.`);
      } else {
        appAlert("Saved", `${user.name} was updated.`);
      }
    } catch (err) {
      appAlert("Could not save", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function setStatus(status: "Inactive" | "Active", done: string) {
    if (!user) return;
    void act(status, "Could not change the status", async () => {
      const t = await token();
      const record = await rawRecord(t);
      await updateUser(t, user.id, { ...record, status });
      appAlert(done, user.name);
    });
  }

  function confirmDelete() {
    if (!user) return;
    appAlert(
      `Delete ${user.name}?`,
      "This permanently removes their account. To keep the record, use Archive instead.",
      [
        { text: "Archive instead", onPress: () => setStatus("Inactive", "Archived") },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            void act("delete", "Could not delete", async () => {
              const t = await token();
              // Release any sites they own first, so none is left pointing at a person who no longer exists.
              const sites = (await loadBackendBootstrap(t)).sites ?? [];
              for (const site of sites) {
                const owners = siteOwnerIds(site as unknown as { ownerId?: string | null; ownerIds?: string[] });
                if (owners.includes(user.id)) await setSiteOwner(t, site.id, owners, user.id, false);
              }
              await deleteUser(t, user.id);
              backToList();
            }),
        },
        { text: "Cancel", style: "cancel" },
      ],
      "danger",
    );
  }

  const s = user ? userState(user.status) : "active";
  const info = STATE_INFO[s];

  return (
    <Screen title="User" backTo={`/platform-org-users/${tenantId}`}>
      {error && (
        <View style={styles.card}>
          <Text style={styles.error}>{error}</Text>
        </View>
      )}
      {!user && !error && <Text style={styles.muted}>Loading…</Text>}

      {user && (
        <>
          <View style={[styles.card, styles.top]}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initialsOf(user.name)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1}>
                {user.name}
              </Text>
              <Text style={styles.muted} numberOfLines={1}>
                {user.email}
              </Text>
            </View>
            <StatusBadge tone={info.tone} label={info.label} />
          </View>

          <View style={[styles.card, { paddingVertical: spacing.xs }]}>
            <Row label="Role" value={roleLabel(user.role)} />
            <Row label="Status" value={user.status} />
            <Row label="Last sign-in" value={formatWhen(user.lastLogin, true)} />
            <Row label="Added" value={formatWhen(user.createdAt)} last />
          </View>

          <View style={styles.actions}>
            <Button variant="outline" loading={busy === "edit"} onPress={openEdit} icon={<Ionicons name="create-outline" size={18} color={colors.foreground} />}>
              Edit
            </Button>
            {["org_admin", "operations_manager", "site_manager"].includes(user.role) && (
              <Button
                variant="outline"
                onPress={() =>
                  router.push({
                    pathname: "/platform-home-layout/[tenantId]",
                    params: { tenantId: tenantId!, userId: user.id, name: user.name },
                  } as never)
                }
                icon={<Ionicons name="grid-outline" size={18} color={colors.foreground} />}
              >
                Edit home screen
              </Button>
            )}
            {s === "pending" && (
              <Button
                variant="outline"
                loading={busy === "invite"}
                onPress={() =>
                  act("invite", "Could not send the invite", async () => {
                    const result = await inviteStaff(await token(), user.id);
                    appAlert("Invite sent", `An invite was emailed to ${result.email}.`);
                  })
                }
                icon={<Ionicons name="mail-outline" size={18} color={colors.foreground} />}
              >
                Resend invite
              </Button>
            )}
            <Button
              variant="outline"
              loading={busy === "unlock"}
              onPress={() =>
                act("unlock", "Could not unlock", async () => {
                  await unlockUser(await token(), user.id);
                  appAlert("Unlocked", `${user.name} can sign in again.`);
                })
              }
              icon={<Ionicons name="lock-open-outline" size={18} color={colors.foreground} />}
            >
              Unlock account
            </Button>
            {s === "archived" ? (
              <Button variant="outline" loading={busy === "Active"} onPress={() => setStatus("Active", "Reactivated")} icon={<Ionicons name="refresh-outline" size={18} color={colors.foreground} />}>
                Reactivate
              </Button>
            ) : (
              <Button variant="outline" loading={busy === "Inactive"} onPress={() => setStatus("Inactive", "Archived")} icon={<Ionicons name="archive-outline" size={18} color={colors.foreground} />}>
                Archive
              </Button>
            )}
            <Button variant="destructive" loading={busy === "delete"} onPress={confirmDelete} icon={<Ionicons name="trash-outline" size={18} color="#fff" />}>
              Delete
            </Button>
            <Text style={styles.note}>Changes are made inside the organisation as its administrator and are recorded under your name.</Text>
          </View>
        </>
      )}

      <Modal visible={!!edit} transparent animationType="slide" onRequestClose={() => setEdit(null)}>
        <Pressable style={styles.backdrop} onPress={() => !saving && setEdit(null)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.grab} />
            <Text style={styles.sheetTitle}>Edit {user?.name}</Text>
            {edit && (
              <>
                <SelectField
                  label="Role"
                  value={edit.roles.find((r) => r.key === edit.roleKey)?.label ?? roleLabel(edit.roleKey)}
                  options={edit.roles.map((r) => r.label)}
                  onChange={(label) => changeRole(edit.roles.find((r) => r.label === label)?.key ?? edit.roleKey)}
                />
                {edit.roleKey === "operations_manager" ? (
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Sites they own</Text>
                    <SearchableList items={edit.sites} fields={(x) => [x.name]} label="Search sites">
                      {(shown) => (
                        <ScrollView style={styles.ownedBox} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                          {edit.sites.length === 0 && <Text style={styles.muted}>No sites yet</Text>}
                          {shown.map((site) => {
                            const on = edit.ownedIds.includes(site.id);
                            const other = site.ownerIds
                              .filter((id) => id !== user?.id)
                              .map((id) => edit.ownerNames[id])
                              .filter(Boolean)
                              .join(", ");
                            return (
                              <Pressable
                                key={site.id}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: on }}
                                onPress={() =>
                                  setEdit({ ...edit, ownedIds: on ? edit.ownedIds.filter((id) => id !== site.id) : [...edit.ownedIds, site.id] })
                                }
                                style={styles.ownedRow}
                              >
                                <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? colors.primary : colors.mutedForeground} />
                                <Text style={styles.ownedName} numberOfLines={1}>
                                  {site.name}
                                </Text>
                                {other ? <Text style={styles.muted}>shared with {other}</Text> : null}
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      )}
                    </SearchableList>
                  </View>
                ) : edit.roleKey === "org_admin" ? (
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Site</Text>
                    <Text style={styles.muted}>All sites (the whole organisation)</Text>
                  </View>
                ) : (
                  <SelectField
                    label="Site"
                    value={edit.sites.find((x) => x.id === edit.siteId)?.name ?? "Choose a site"}
                    options={edit.sites.map((x) => x.name)}
                    onChange={(name) => setEdit({ ...edit, siteId: edit.sites.find((x) => x.name === name)?.id ?? edit.siteId })}
                  />
                )}
                <SelectField
                  label="Status"
                  value={edit.status}
                  options={Array.from(new Set(["Active", "Inactive", edit.status]))}
                  onChange={(status) => setEdit({ ...edit, status })}
                />
                <View style={styles.sheetButtons}>
                  <View style={{ flex: 1 }}>
                    <Button variant="outline" disabled={saving} onPress={() => setEdit(null)}>
                      Cancel
                    </Button>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button loading={saving} onPress={saveEdit}>
                      Save
                    </Button>
                  </View>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.rowDivider]}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.xl + 6,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      marginBottom: spacing.sm + 2,
    },
    top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.secondary, alignItems: "center", justifyContent: "center" },
    avatarText: { fontSize: typography.h2, fontWeight: "700", color: colors.mutedForeground },
    name: { fontSize: typography.h1, fontWeight: "600", color: colors.foreground },
    muted: { fontSize: typography.small + 1, color: colors.mutedForeground },
    error: { color: colors.destructive },
    row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md, paddingVertical: spacing.md },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
    rowValue: { fontSize: typography.small + 1, fontWeight: "600", color: colors.foreground, flexShrink: 1, textAlign: "right" },
    actions: { gap: spacing.sm },
    note: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center", marginTop: spacing.xs },
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
    sheet: {
      backgroundColor: colors.card,
      borderTopLeftRadius: radius.xl + 8,
      borderTopRightRadius: radius.xl + 8,
      padding: spacing.lg,
      // Never behind the phone's own navigation bar: the sheet pads itself well clear of it.
      paddingBottom: spacing.xl * 2,
      gap: spacing.sm,
    },
    grab: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.sm },
    sheetTitle: { fontSize: typography.h2, fontWeight: "700", color: colors.foreground },
    field: { gap: 6 },
    fieldLabel: { fontSize: typography.small + 1, color: colors.mutedForeground },
    ownedBox: { maxHeight: 132, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md },
    ownedRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
    ownedName: { flex: 1, fontSize: typography.body, color: colors.foreground },
    sheetButtons: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  }),
);
