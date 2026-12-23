import { useEffect, useState } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { FormSteps } from "@/components/FormSteps";
import { Button } from "@/components/Button";
import { Checkbox } from "@/components/Checkbox";
import { SearchableList } from "@/components/SearchableList";
import { SelectField } from "@/components/SelectField";
import { appAlert } from "@/components/Dialog";
import { createEvent, getEvent, listEventModuleChoices, updateEvent, type SomaEvent } from "@/api/client";
import {
  COMMON_ZONES,
  EVENT_MODULES,
  FIELD_HELP,
  moduleLabel,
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

/** Create or change an event in three short steps: the basics, the timeline, then the modules its workspace gets. `?id=` edits one. */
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
  const [choices, setChoices] = useState<string[] | null>(null);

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

  // The modules the organiser's plan offers. One already on stays listed so it can be switched off.
  useEffect(() => {
    if (!token || loading) return;
    let live = true;
    listEventModuleChoices(token)
      .then((keys) => {
        if (!live) return;
        setChoices([...keys, ...form.modules.filter((m) => !keys.includes(m))]);
        if (!editing) setForm((f) => ({ ...f, modules: f.modules.filter((m) => keys.includes(m)) }));
      })
      .catch(() => live && setChoices([]));
    return () => {
      live = false;
    };
    // Once the form has its starting values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, loading]);

  if (!on || !canManage) return <Redirect href={homePath as never} />;
  if (loading) return <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />;

  const zoneOk = isValidZone(form.timezone.trim());
  const timeline = !zoneOk ? "Check the time zone" : timelineProblem(form);
  // Select all / Clear all act on what the search shows, so "search, then select all" picks just those.
  const setMany = (keys: string[], on: boolean) =>
    patch({ modules: on ? [...form.modules, ...keys.filter((k) => !form.modules.includes(k))] : form.modules.filter((m) => !keys.includes(m)) });
  const toggleModule = (key: string) =>
    patch({ modules: form.modules.includes(key) ? form.modules.filter((m) => m !== key) : [...form.modules, key] });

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
              <SelectField label="Time zone" value={form.timezone} options={COMMON_ZONES} onChange={(timezone) => patch({ timezone })} searchable />
              <Text style={styles.muted}>{FIELD_HELP.timezone}</Text>
              <View style={styles.phase}>
                <Text style={styles.phaseTitle}>Setup <Text style={styles.muted}>(optional)</Text></Text>
                <Text style={styles.muted}>{FIELD_HELP.buildStart}</Text>
                {field("Build starts", form.buildStart, (buildStart) => patch({ buildStart }), { autoCapitalize: "none", placeholder: "2027-03-01 08:00", keyboardType: "numbers-and-punctuation" })}
              </View>
              <View style={styles.phase}>
                <Text style={styles.phaseTitle}>Event <Text style={styles.muted}>(guests in)</Text></Text>
                <Text style={styles.muted}>{FIELD_HELP.timeline.split(". ")[1]}</Text>
                {field("Doors open", form.liveStart, (liveStart) => patch({ liveStart }), { autoCapitalize: "none", placeholder: "2027-03-03 10:00", keyboardType: "numbers-and-punctuation" })}
                {field("Doors close", form.liveEnd, (liveEnd) => patch({ liveEnd }), { autoCapitalize: "none", placeholder: "2027-03-04 22:00", keyboardType: "numbers-and-punctuation" })}
              </View>
              <View style={styles.phase}>
                <Text style={styles.phaseTitle}>Pack-down <Text style={styles.muted}>(optional)</Text></Text>
                <Text style={styles.muted}>{FIELD_HELP.teardownEnd}</Text>
                {field("Teardown ends", form.teardownEnd, (teardownEnd) => patch({ teardownEnd }), { autoCapitalize: "none", placeholder: "2027-03-05 18:00", keyboardType: "numbers-and-punctuation" })}
              </View>
              <Text style={timeline && form.liveStart && form.liveEnd ? styles.problem : styles.muted}>
                {timeline && form.liveStart && form.liveEnd
                  ? timeline
                  : `Workspace opens ${form.buildStart || form.liveStart || "once the times are set"} and closes ${form.teardownEnd || form.liveEnd || "once the times are set"}.`}
              </Text>
            </>
          ),
        },
        {
          key: "modules",
          title: "Modules",
          blurb: FIELD_HELP.modules,
          blocked: choices === null ? "Loading the modules your plan includes" : null,
          content: (
            <>
              {choices !== null && choices.length === 0 && (
                <Text style={styles.muted}>Your plan has no extra modules for events. The workspace still has sites, tasks and clock-in.</Text>
              )}
              <SearchableList items={choices ?? []} fields={(key) => [moduleLabel(key), EVENT_MODULES[key]?.help ?? ""]} label="Search modules">
                {(shown) => {
                  const allOn = shown.length > 0 && shown.every((k) => form.modules.includes(k));
                  return (
                    <>
                      {shown.length > 0 && (
                        <View style={styles.selectRow}>
                          <Text style={styles.muted}>
                            {form.modules.length} of {choices?.length ?? 0} chosen
                          </Text>
                          <Button variant="ghost" onPress={() => setMany(shown, !allOn)}>
                            {allOn ? "Clear all" : "Select all"}
                          </Button>
                        </View>
                      )}
                      <View style={styles.list}>
                        {shown.length === 0 && <Text style={styles.muted}>No modules found</Text>}
                        {shown.map((key) => (
                          <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: form.modules.includes(key) }} style={styles.siteRow} onPress={() => toggleModule(key)}>
                            <Checkbox checked={form.modules.includes(key)} onChange={() => toggleModule(key)} />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.siteName}>{moduleLabel(key)}</Text>
                              <Text style={styles.muted}>{EVENT_MODULES[key]?.help}</Text>
                            </View>
                          </Pressable>
                        ))}
                      </View>
                    </>
                  );
                }}
              </SearchableList>
              <Text style={styles.muted}>Sites, tasks and clock-in are always on. You can change modules later.</Text>
              {!editing && (
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Publish when saved</Text>
                    <Text style={styles.muted}>{"Publishing makes the event's workspace so you can set it up. The event then goes live by itself when build starts."}</Text>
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
    phase: { gap: 8, borderLeftWidth: 2, borderLeftColor: colors.primary, paddingLeft: 12 },
    phaseTitle: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    problem: { fontSize: typography.small, color: colors.destructive },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: typography.body, color: colors.foreground, backgroundColor: colors.card },
    multiline: { minHeight: 90, textAlignVertical: "top" },
    list: { gap: 2, maxHeight: 280 },
    siteRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
    siteName: { fontSize: typography.body, color: colors.foreground, flex: 1 },
    selectRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
    rowBetween: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  }),
);
