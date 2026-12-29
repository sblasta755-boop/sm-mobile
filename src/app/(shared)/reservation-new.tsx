import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { addReservation, getReservationTables } from "@/api/client";
import { Checkbox } from "@/components/Checkbox";
import { appAlert } from "@/components/Dialog";
import { FormSteps } from "@/components/FormSteps";
import { Field, TableChooser } from "@/components/reservations";
import { newClientToken, venueTimeNow, venueToday, type ReservationFreeTable } from "@/domain/reservations";
import { useSmartClean } from "@/features/store";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A phone call or a walk-in, keyed in by staff. */
export default function NewReservationScreen() {
  useThemeVersion();
  const params = useLocalSearchParams<{ siteId: string; date?: string }>();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const siteId = String(params.siteId ?? "");
  const [date, setDate] = useState(params.date ?? venueToday());
  const [time, setTime] = useState(() => ((params.date ?? venueToday()) === venueToday() ? venueTimeNow() : "18:00"));
  const [partyText, setParty] = useState("2");
  const party = Math.min(100, Number(partyText.replace(/\D/g, "")) || 0);
  const [arrived, setArrived] = useState(false);
  const [tables, setTables] = useState<ReservationFreeTable[] | null>(null);
  const [tableIds, setTableIds] = useState<string[]>([]);
  const [form, setForm] = useState({ name: "", phone: "", email: "", occasion: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [clientToken] = useState(newClientToken);
  const whenOk = DAY.test(date) && CLOCK.test(time) && party > 0;
  const emailOk = !form.email.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim());

  useEffect(() => {
    setTables(null);
    setTableIds([]);
    if (!token || !whenOk) return;
    getReservationTables(token, { siteId, date, time, party })
      .then((r) => setTables(r.tables))
      .catch((e) => {
        setTables([]);
        appAlert("Could not load the tables", e instanceof Error ? e.message : undefined);
      });
  }, [token, siteId, date, time, party, whenOk]);

  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    if (!token || saving) return;
    setSaving(true);
    try {
      await addReservation(token, {
        siteId,
        date,
        time,
        party,
        tableIds,
        arrived,
        ...form,
        email: form.email.trim(),
        clientToken,
      });
      router.back();
    } catch (e) {
      appAlert("Could not add the booking", e instanceof Error ? e.message : undefined);
      setSaving(false);
    }
  };

  return (
    <FormSteps
      title="New booking"
      backTo="/reservations"
      submitLabel="Add booking"
      saving={saving}
      onSubmit={submit}
      steps={[
        {
          key: "when",
          title: "When",
          blocked: whenOk ? null : "Set the day, time and number of people",
          content: (
            <>
              <Field label="Day (YYYY-MM-DD)" value={date} onChange={setDate} keyboard="numbers-and-punctuation" maxLength={10} />
              <Field label="Time (HH:MM)" value={time} onChange={setTime} keyboard="numbers-and-punctuation" maxLength={5} />
              <Field label="People" value={partyText} onChange={setParty} keyboard="number-pad" maxLength={3} />
              <Pressable
                style={styles.row}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: arrived }}
                onPress={() => setArrived((a) => !a)}
              >
                <Checkbox checked={arrived} onChange={setArrived} />
                <Text style={styles.text}>Walk-in: the guests are here now</Text>
              </Pressable>
            </>
          ),
        },
        {
          key: "tables",
          title: "Tables",
          blurb: "Choose none to have one picked.",
          content: <TableChooser tables={tables} value={tableIds} onChange={setTableIds} />,
        },
        {
          key: "guest",
          title: "Guest",
          blocked: !form.name.trim() ? "Enter the guest's name" : !emailOk ? "Check the email address" : null,
          content: (
            <View style={styles.stack}>
              <Field label="Name" value={form.name} onChange={set("name")} maxLength={120} />
              <Field label="Phone (optional)" value={form.phone} onChange={set("phone")} keyboard="phone-pad" maxLength={40} />
              <Field label="Email (optional, sends a confirmation)" value={form.email} onChange={set("email")} keyboard="email-address" maxLength={254} />
              <Field label="Occasion (optional)" value={form.occasion} onChange={set("occasion")} maxLength={60} />
              <Field label="Notes (optional)" value={form.notes} onChange={set("notes")} multiline maxLength={500} />
            </View>
          ),
        },
      ]}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    text: { fontSize: typography.body, color: colors.foreground },
  }),
);
