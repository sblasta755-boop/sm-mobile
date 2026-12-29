import { useEffect, useState } from "react";
import { Share, StyleSheet, Switch, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { getReservationSettings, saveReservationSettings } from "@/api/client";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { BookingExtrasStep } from "@/components/BookingExtrasStep";
import { FormSteps } from "@/components/FormSteps";
import { Field } from "@/components/reservations";
import { Screen } from "@/components/Screen";
import { TableSwitchList } from "@/components/TableSwitchList";
import type { ReservationConfig, ReservationSettings } from "@/domain/reservations";
import { VenueSettingsStep } from "@/components/VenueSettingsStep";
import { useSmartClean } from "@/features/store";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const TIMES = [
  ["firstSeating", "First seating (HH:MM)"],
  ["lastSeating", "Last seating (HH:MM)"],
] as const;
const HOURS = [
  ["slotMinutes", "Minutes between times"],
  ["bufferMinutes", "Minutes to clear a table"],
  ["smallMinutes", "Stay, 1 to 2 people (min)"],
  ["mediumMinutes", "Stay, 3 to 6 people (min)"],
  ["largeMinutes", "Stay, 7 or more (min)"],
] as const;
const LIMITS = [
  ["maxParty", "Largest group online"],
  ["approvalFrom", "Needs approval from (people)"],
  ["advanceDays", "Days ahead"],
  ["noticeMinutes", "Minutes of notice"],
  ["reminderHours", "Remind guests (hours before, 0 off)"],
  ["graceMinutes", "Release a late table after (min, 0 never)"],
] as const;

/** A site's booking rules and which tables can be booked. */
export default function ReservationSettingsScreen() {
  useThemeVersion();
  const params = useLocalSearchParams<{ siteId: string }>();
  const siteId = String(params.siteId ?? "");
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [settings, setSettings] = useState<ReservationSettings | null>(null);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(false);
  // Numbers are kept as typed and converted when saved.
  const [config, setConfig] = useState<Record<string, string>>({});
  const [tables, setTables] = useState<ReservationSettings["tables"]>([]);
  const [saving, setSaving] = useState(false);
  // Typed in rand; stored in cents.
  const [approvalAmount, setApprovalAmount] = useState("0");
  const [venueSpaces, setVenueSpaces] = useState<ReservationConfig["venueSpaces"]>([]);
  const [blockedDates, setBlockedDates] = useState<string[]>([]);

  useEffect(() => {
    if (!token) return;
    getReservationSettings(token, siteId)
      .then((s) => {
        setSettings(s);
        setOnline(s.onlineEnabled);
        setConfig(Object.fromEntries(Object.entries(s.config).map(([k, v]) => [k, String(v)])));
        setTables(s.tables);
        setApprovalAmount(String(s.config.preorderApprovalFromCents / 100));
        setVenueSpaces(s.config.venueSpaces);
        setBlockedDates(s.config.blockedDates);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the settings"));
  }, [token, siteId]);

  if (!settings) {
    return (
      <Screen title="Booking settings" backTo="/reservations">
        <Text style={styles.muted}>{error || "Loading..."}</Text>
      </Screen>
    );
  }

  const submit = async () => {
    if (!token || saving) return;
    setSaving(true);
    try {
      const next = Object.fromEntries(
        Object.entries(settings.config).map(([k, v]) => [
          k,
          typeof v === "number" ? Math.trunc(Number(config[k])) : typeof v === "boolean" ? config[k] === "true" : config[k],
        ]),
      ) as unknown as ReservationConfig;
      next.venueSpaces = venueSpaces;
      next.blockedDates = blockedDates;
      next.preorderApprovalFromCents = Math.round(Number(approvalAmount.replace(",", ".")) * 100) || 0;
      await saveReservationSettings(token, siteId, {
        onlineEnabled: online,
        config: next,
        tables: tables.map(({ id, bookable, capacity, minParty }) => ({ id, bookable, capacity, minParty })),
      });
      router.back();
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : undefined);
      setSaving(false);
    }
  };

  const field = (key: string, label: string, numeric = true) => (
    <Field
      key={key}
      label={label}
      value={config[key] ?? ""}
      onChange={(v) => setConfig((c) => ({ ...c, [key]: v }))}
      keyboard={numeric ? "number-pad" : "numbers-and-punctuation"}
    />
  );
  return (
    <FormSteps
      title="Booking settings"
      backTo="/reservations"
      submitLabel="Save"
      saving={saving}
      onSubmit={submit}
      steps={[
        {
          key: "online",
          title: "Online booking",
          content: (
            <>
              <View style={styles.row}>
                <Text style={[styles.text, styles.grow]}>Guests can book online at this site</Text>
                <Switch value={online} onValueChange={setOnline} />
              </View>
              {settings.url ? (
                <>
                  <Text selectable style={styles.text}>
                    {settings.url}
                  </Text>
                  <Button variant="outline" onPress={() => void Share.share({ message: settings.url! })}>
                    Share booking link
                  </Button>
                </>
              ) : (
                <Text style={styles.muted}>The public link is made the first time you save.</Text>
              )}
            </>
          ),
        },
        {
          key: "extras",
          title: "Closed days and waiting list",
          content: (
            <>
              <BookingExtrasStep
                token={token ?? ""}
                settings={settings}
                blockedDates={blockedDates}
                onBlockedDates={setBlockedDates}
              />
              <View style={styles.row}>
                <Text style={[styles.text, styles.grow]}>Guests can join a waiting list for a full time</Text>
                <Switch
                  value={config.waitlistEnabled === "true"}
                  onValueChange={(v) => setConfig((c) => ({ ...c, waitlistEnabled: String(v) }))}
                />
              </View>
              {config.waitlistEnabled === "true" && field("waitlistOfferMinutes", "Minutes an offered table is held")}
              <View style={styles.row}>
                <Text style={[styles.text, styles.grow]}>
                  Tell managers and supervisors about new and cancelled bookings
                </Text>
                <Switch
                  value={config.notifyNewBookings === "true"}
                  onValueChange={(v) => setConfig((c) => ({ ...c, notifyNewBookings: String(v) }))}
                />
              </View>
              {field("keepDetailsDays", "Remove guest details after (days)")}
            </>
          ),
        },
        {
          key: "hours",
          title: "Times",
          blurb: "A last seating earlier than the first one is after midnight.",
          content: (
            <>
              {TIMES.map(([k, l]) => field(k, l, false))}
              {HOURS.map(([k, l]) => field(k, l))}
            </>
          ),
        },
        {
          key: "limits",
          title: "Limits",
          content: (
            <>
              {LIMITS.map(([k, l]) => field(k, l))}
              <Field
                label="Rules shown to guests (optional)"
                value={config.policyText ?? ""}
                onChange={(v) => setConfig((c) => ({ ...c, policyText: v }))}
                multiline
                maxLength={2000}
              />
            </>
          ),
        },
        {
          key: "food",
          title: "Food ordering",
          blurb: "Guests can order from this site's menu when they book, and pay at the venue.",
          content: (
            <>
              <View style={styles.row}>
                <Text style={[styles.text, styles.grow]}>Guests can order food with a booking</Text>
                <Switch
                  value={config.preorderEnabled === "true"}
                  onValueChange={(v) => setConfig((c) => ({ ...c, preorderEnabled: String(v) }))}
                />
              </View>
              {config.preorderEnabled === "true" && (
                <>
                  <Text style={styles.text}>Send it to the kitchen</Text>
                  {(
                    [
                      ["before", "Shortly before they arrive"],
                      ["arrival", "When they arrive"],
                    ] as const
                  ).map(([value, label]) => (
                    <Button
                      key={value}
                      variant={config.preorderKitchen === value ? "primary" : "outline"}
                      onPress={() => setConfig((c) => ({ ...c, preorderKitchen: value }))}
                    >
                      {label}
                    </Button>
                  ))}
                  {config.preorderKitchen === "before" && field("preorderLeadMinutes", "Minutes before the booking")}
                  {field("preorderCutoffMinutes", "Changes close (minutes before)")}
                  <Field
                    label="Approve orders from (amount, 0 off)"
                    value={approvalAmount}
                    onChange={setApprovalAmount}
                    keyboard="numbers-and-punctuation"
                  />
                </>
              )}
            </>
          ),
        },
        {
          key: "venue",
          title: "Venue bookings",
          blurb: "Functions are requests: you quote or approve each one before it blocks anything.",
          content: (
            <>
              <View style={styles.row}>
                <Text style={[styles.text, styles.grow]}>Guests can ask to book the venue</Text>
                <Switch
                  value={config.venueEnabled === "true"}
                  onValueChange={(v) => setConfig((c) => ({ ...c, venueEnabled: String(v) }))}
                />
              </View>
              {config.venueEnabled === "true" && (
                <>
                  {field("venueNoticeDays", "Days of notice")}
                  {field("venueAdvanceDays", "Days ahead")}
                  {field("venueQuoteDays", "Days a quote holds the space")}
                  {field("venueBufferMinutes", "Minutes to clear after")}
                  <VenueSettingsStep spaces={settings.spaces} value={venueSpaces} onChange={setVenueSpaces} />
                </>
              )}
            </>
          ),
        },
        {
          key: "tables",
          title: "Tables",
          blurb: "Switch off a table guests may not book. Leave seats empty to use the site layout.",
          content: <TableSwitchList seats tables={tables} onChange={setTables} />,
        },
      ]}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    text: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
