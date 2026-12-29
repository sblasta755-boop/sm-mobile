import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { addVenueBooking, getVenueSpaces } from "@/api/client";
import { Checkbox } from "@/components/Checkbox";
import { appAlert } from "@/components/Dialog";
import { FormSteps } from "@/components/FormSteps";
import { Field } from "@/components/reservations";
import {
  newClientToken,
  VENUE_NEEDS,
  venueToday,
  type VenueFields,
  type VenueNeed,
  type VenueSpace,
} from "@/domain/reservations";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A function agreed by phone or in person, keyed in by a manager. */
export default function NewVenueBookingScreen() {
  useThemeVersion();
  const params = useLocalSearchParams<{ siteId: string; date?: string }>();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const siteId = String(params.siteId ?? "");
  const [spaces, setSpaces] = useState<VenueSpace[] | null>(null);
  const [search, setSearch] = useState("");
  const [confirmed, setConfirmed] = useState(true);
  const [saving, setSaving] = useState(false);
  const [partyText, setParty] = useState("20");
  const [form, setForm] = useState<VenueFields>(() => ({
    space: "site",
    date: params.date ?? venueToday(),
    start: "18:00",
    end: "23:00",
    party: 20,
    name: "",
    phone: "",
    email: "",
    occasion: "",
    needs: [],
    notes: "",
    clientToken: newClientToken(),
  }));
  const set = (key: keyof VenueFields) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const party = Math.min(2000, Number(partyText.replace(/\D/g, "")) || 0);
  const whenOk =
    DAY.test(form.date) && CLOCK.test(form.start) && CLOCK.test(form.end) && form.start !== form.end && party > 0;
  const emailOk = !form.email.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim());

  useEffect(() => {
    if (!token) return;
    getVenueSpaces(token, siteId)
      .then((r) => setSpaces(r.spaces))
      .catch((e) => {
        setSpaces([]);
        appAlert("Could not load the spaces", e instanceof Error ? e.message : undefined);
      });
  }, [token, siteId]);

  const toggle = (need: VenueNeed) =>
    setForm((f) => ({
      ...f,
      needs: f.needs.includes(need) ? f.needs.filter((n) => n !== need) : [...f.needs, need],
    }));

  const submit = async () => {
    if (!token || saving) return;
    setSaving(true);
    try {
      await addVenueBooking(token, { ...form, party, email: form.email.trim(), siteId, confirmed });
      router.back();
    } catch (e) {
      appAlert("Could not add the booking", e instanceof Error ? e.message : undefined);
      setSaving(false);
    }
  };

  const term = search.trim().toLowerCase();
  return (
    <FormSteps
      title="New venue booking"
      backTo="/reservations"
      submitLabel="Add booking"
      saving={saving}
      onSubmit={submit}
      steps={[
        {
          key: "space",
          title: "Space",
          content: (
            <>
              <Field label="Search spaces" value={search} onChange={setSearch} />
              {!spaces && <Text style={styles.muted}>Loading...</Text>}
              {(spaces ?? [])
                .filter((s) => s.name.toLowerCase().includes(term))
                .map((s) => (
                  <Pressable
                    key={s.key}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: form.space === s.key }}
                    onPress={() => set("space")(s.key)}
                    style={[styles.space, form.space === s.key && styles.spaceOn]}
                  >
                    <Text style={styles.text}>{s.name}</Text>
                    <Text style={styles.muted}>{s.seats} seats</Text>
                  </Pressable>
                ))}
            </>
          ),
        },
        {
          key: "when",
          title: "When",
          blocked: whenOk ? null : "Set the day, times and number of people",
          content: (
            <>
              <Field label="Day (YYYY-MM-DD)" value={form.date} onChange={set("date")} keyboard="numbers-and-punctuation" maxLength={10} />
              <Field label="From (HH:MM)" value={form.start} onChange={set("start")} keyboard="numbers-and-punctuation" maxLength={5} />
              <Field label="Until (HH:MM)" value={form.end} onChange={set("end")} keyboard="numbers-and-punctuation" maxLength={5} />
              <Field label="People expected" value={partyText} onChange={setParty} keyboard="number-pad" maxLength={4} />
            </>
          ),
        },
        {
          key: "event",
          title: "Event",
          blocked: !form.name.trim() ? "Enter the contact's name" : !emailOk ? "Check the email address" : null,
          content: (
            <View style={styles.stack}>
              <Field label="Kind of event" value={form.occasion} onChange={set("occasion")} maxLength={60} />
              <Field label="Contact name" value={form.name} onChange={set("name")} maxLength={120} />
              <Field label="Phone (optional)" value={form.phone} onChange={set("phone")} keyboard="phone-pad" maxLength={40} />
              <Field label="Email (optional, sends a confirmation)" value={form.email} onChange={set("email")} keyboard="email-address" maxLength={254} />
              {(Object.keys(VENUE_NEEDS) as VenueNeed[]).map((need) => (
                <View key={need} style={styles.row}>
                  <Checkbox checked={form.needs.includes(need)} onChange={() => toggle(need)} />
                  <Text style={styles.text}>{VENUE_NEEDS[need]}</Text>
                </View>
              ))}
              <Field label="Anything else (optional)" value={form.notes} onChange={set("notes")} multiline maxLength={500} />
              <View style={styles.row}>
                <Checkbox checked={confirmed} onChange={setConfirmed} />
                <Text style={[styles.text, styles.grow]}>Already agreed: block the space now. Untick to quote it first.</Text>
              </View>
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
    grow: { flex: 1 },
    space: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    spaceOn: { borderColor: colors.primary, borderWidth: 2 },
    text: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
