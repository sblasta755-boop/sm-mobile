import { useEffect, useMemo, useState } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { FormSteps } from "@/components/FormSteps";
import { Checkbox } from "@/components/Checkbox";
import { SearchableList } from "@/components/SearchableList";
import { SelectField } from "@/components/SelectField";
import { appAlert } from "@/components/Dialog";
import { createEvent, getEvent, updateEvent, type SomaEvent } from "@/api/client";
import {
  COMMON_ZONES,
  FIELD_HELP,
  blankEventForm,
  formFromEvent,
  inputFromForm,
  isValidZone,
  timelineProblem,
  type EventFormValues,
} from "@/domain/events";
import { useCanManageEvents, useEventsOn } from "@/features/events";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** Create or change an event in three short steps: the basics, the timeline, then the sites. `?id=` edits one. */
export default function EventNewScreen() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { state } = useSmartClean();
  const on = useEventsOn();
  const canManage = useCanManageEvents();
  const homePath = useHomePath();
  const token = state.accessToken;
  const [form, setForm] = useState<EventFormValues>(blankEventForm);
  const [editing, setEditing] = useState<SomaEvent | null>(null);
  const [loading, setLoading] = useState(!!id);
  const [publish, setPublish] = useState(false);
  const [saving, setSaving] = useState(false);
  const patch = (p: Partial<EventFormValues>) => setForm((f) => ({ ...f, ...p }));
  const sites = useMemo(() => state.sites.map((s) => ({ id: s.id, name: s.name })), [state.sites]);

  useEffect(() => {
    if (!id || !token) return;
    let live = true;
    getEvent(token, id)
      .then((e) => {
        if (!live) return;
        setEditing(e);
        setForm(formFromEvent(e));
      })
      .catch((error) => appAlert("Could not open the event", error instanceof Error ? error.message : "Please try again."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id, token]);

  if (!on || !canManage) return <Redirect href={homePath as never} />;
  if (loading) return <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />;

  const zoneOk = isValidZone(form.timezone.trim());
  const timeline = !zoneOk ? "Check the time zone" : timelineProblem(form);
  const toggleSite = (siteId: string) =>
    patch({ siteIds: form.siteIds.includes(siteId) ? form.siteIds.filter((s) => s !== siteId) : [...form.siteIds, siteId] });

  const save = async () => {
    if (!token || saving) return;
    setSaving(true);
    try {
      const input = inputFromForm(form);
      const saved = editing ? await updateEvent(token, editing.id, input) : await createEvent(token, input, publish);
      router.replace(`/event/${saved.id}` as never);
    } catch (error) {
      appAlert("Could not save the event", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, value: string, onChangeText: (v: string) => void, extra: Record<string, unknown> = {}, hint?: string) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {!!hint && <Text style={styles.muted}>{hint}</Text>}
      <TextInput style={[styles.input, extra.multiline ? styles.multiline : null]} value={value} onChangeText={onChangeText} placeholderTextColor={colors.mutedForeground} accessibilityLabel={label} {...extra} />
    </View>
  );

  return (
    <FormSteps
      title={editing ? "Edit event" : "New event"}
      backTo={editing ? `/event/${editing.id}` : "/events"}
      submitLabel={editing ? "Save" : publish ? "Publish event" : "Save draft"}
      saving={saving}
      onSubmit={save}
      steps={[
        {
          key: "basics",
          title: "Basics",
          blocked: !form.name.trim() ? "Give the event a name" : null,
          content: (
            <>
              {field("Name", form.name, (name) => patch({ name }), { maxLength: 160 })}
              {field("Venue", form.venue, (venue) => patch({ venue }), { maxLength: 200 })}
              {field("Expected attendance (optional)", form.expectedAttendance, (expectedAttendance) => patch({ expectedAttendance }), { keyboardType: "number-pad" })}
              {field("Notes (optional)", form.description, (description) => patch({ description }), { multiline: true, maxLength: 5000 })}
            </>
          ),
        },
        {
          key: "timeline",
          title: "Timeline",
          blurb: "Write times like 2027-03-03 10:00.",
          blocked: timeline,
          content: (
            <>
              <Text style={styles.muted}>{FIELD_HELP.timeline}</Text>
              <Text style={styles.muted}>{FIELD_HELP.timezone}</Text>
              <SelectField label="Time zone" value={form.timezone} options={COMMON_ZONES} onChange={(timezone) => patch({ timezone })} searchable />
              {field("Build starts (optional)", form.buildStart, (buildStart) => patch({ buildStart }), { autoCapitalize: "none", placeholder: "2027-03-01 08:00", keyboardType: "numbers-and-punctuation" }, FIELD_HELP.buildStart)}
              {field("Doors open", form.liveStart, (liveStart) => patch({ liveStart }), { autoCapitalize: "none", placeholder: "2027-03-03 10:00", keyboardType: "numbers-and-punctuation" }, FIELD_HELP.liveStart)}
              {field("Doors close", form.liveEnd, (liveEnd) => patch({ liveEnd }), { autoCapitalize: "none", placeholder: "2027-03-04 22:00", keyboardType: "numbers-and-punctuation" }, FIELD_HELP.liveEnd)}
              {field("Teardown ends (optional)", form.teardownEnd, (teardownEnd) => patch({ teardownEnd }), { autoCapitalize: "none", placeholder: "2027-03-05 18:00", keyboardType: "numbers-and-punctuation" }, FIELD_HELP.teardownEnd)}
            </>
          ),
        },
        {
          key: "sites",
          title: "Sites",
          blurb: FIELD_HELP.sites,
          content: (
            <>
              <SearchableList items={sites} fields={(s) => [s.name]} label="Search sites">
                {(shown) => (
                  <View style={styles.list}>
                    {shown.length === 0 && <Text style={styles.muted}>No sites found</Text>}
                    {shown.map((s) => (
                      <Pressable key={s.id} accessibilityRole="checkbox" accessibilityState={{ checked: form.siteIds.includes(s.id) }} style={styles.siteRow} onPress={() => toggleSite(s.id)}>
                        <Checkbox checked={form.siteIds.includes(s.id)} onChange={() => toggleSite(s.id)} />
                        <Text style={styles.siteName}>{s.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </SearchableList>
              <Text style={styles.muted}>
                {form.siteIds.length} site{form.siteIds.length === 1 ? "" : "s"} chosen
              </Text>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Switch these sites on and off with the event</Text>
                  <Text style={styles.muted}>For a venue made just for this event. They turn on when it goes live and off when it closes. Leave this off for sites that run all year.</Text>
                </View>
                <Switch value={form.ownSites} onValueChange={(ownSites) => patch({ ownSites })} />
              </View>
              {!editing && (
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Publish when saved</Text>
                    <Text style={styles.muted}>A published event goes live by itself when build starts. Needs at least one site.</Text>
                  </View>
                  <Switch value={publish} onValueChange={setPublish} />
                </View>
              )}
            </>
          ),
        },
      ]}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    field: { gap: 6 },
    label: { fontSize: typography.small, fontWeight: "700", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: typography.body, color: colors.foreground, backgroundColor: colors.card },
    multiline: { minHeight: 90, textAlignVertical: "top" },
    list: { gap: 2, maxHeight: 280 },
    siteRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
    siteName: { fontSize: typography.body, color: colors.foreground, flex: 1 },
    rowBetween: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  }),
);
