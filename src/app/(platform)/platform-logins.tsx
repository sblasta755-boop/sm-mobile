import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Sharing from "expo-sharing";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { BarRows } from "@/components/PlatformHomeKit";
import { useSmartClean } from "@/features/store";
import {
  exportPlatformLoginEventsCsv,
  getPlatformLoginDevices,
  getPlatformLoginGeo,
  getPlatformLoginOverview,
  getPlatformLoginSecurity,
  getPlatformLoginSessions,
  getPlatformLoginSettings,
  listPlatformLoginEvents,
  listPlatformOrganisations,
  savePlatformLoginSettings,
  type LoginCount,
  type LoginEventRow,
} from "@/api/client";
import {
  EVENT_OPTIONS,
  LOGIN_RANGES,
  changeFraction,
  countryName,
  coverageNote,
  deviceLine,
  eventLabel,
  placeLabel,
  rateChangeLabel,
  reasonLabel,
} from "@/domain/loginInsights";
import { WEEKDAYS, changeLabel, heatLevel, logTime, matchOrganisations, pct, roleLabel } from "@/domain/notificationInsights";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

type Section = "overview" | "security" | "devices" | "geo" | "sessions" | "events" | "settings";
const SECTIONS: { value: Section; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "security", label: "Security" },
  { value: "devices", label: "Devices" },
  { value: "geo", label: "Places" },
  { value: "sessions", label: "Sessions" },
  { value: "events", label: "Events" },
  { value: "settings", label: "Settings" },
];
const RETENTION_LABEL: Record<number, string> = { 30: "30 days", 90: "90 days", 365: "1 year" };

type Query = { days: number; tenantId?: string };
type SectionProps = { token: string | null; query: Query };

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <TextInput style={styles.input} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.mutedForeground} accessibilityLabel={placeholder} autoCapitalize="none" />
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
      {hint ? <Text style={styles.muted}>{hint}</Text> : null}
    </View>
  );
}

function Note({ text }: { text: string }) {
  return text ? <Text style={[styles.muted, styles.note]}>{text}</Text> : null;
}

const rows = (items: LoginCount[]) => items.map((c) => ({ label: c.label, value: c.count }));

function useLoaded<T>(load: () => Promise<T | null>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLoading(true);
    load()
      .then((r) => live && setData(r))
      .catch((e) => live && appAlert("Could not load", e instanceof Error ? e.message : "Please try again."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, loading };
}

/**
 * Sign-in analytics on the phone: volume and success rate, security signals, devices, places, live sessions, the
 * event log and how long records are kept. The same figures as the web console's Sign-ins tab. Platform operators only.
 */
export default function PlatformLoginsScreen() {
  useThemeVersion();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [section, setSection] = useState<Section>("overview");
  const [days, setDays] = useState<number>(30);
  const [tenantId, setTenantId] = useState("");
  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  const [orgOpen, setOrgOpen] = useState(false);
  const [orgQuery, setOrgQuery] = useState("");
  const query = useMemo(() => ({ days, tenantId: tenantId || undefined }), [days, tenantId]);

  useEffect(() => {
    if (!token) return;
    listPlatformOrganisations(token, 1, 100)
      .then((r) => setOrgs(r.items.map((o) => ({ id: o.id, name: o.name }))))
      .catch(() => setOrgs([]));
  }, [token]);

  return (
    <Screen title="Sign-ins">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {SECTIONS.map((s) => <Chip key={s.value} on={section === s.value} label={s.label} onPress={() => setSection(s.value)} />)}
      </ScrollView>
      {section !== "settings" && (
        <>
          <View style={styles.row}>
            {LOGIN_RANGES.map((d) => <Chip key={d} on={days === d} label={d === 365 ? "1 year" : `${d} days`} onPress={() => setDays(d)} />)}
            <Chip on={orgOpen || !!tenantId} label={orgs.find((o) => o.id === tenantId)?.name ?? "All organisations"} onPress={() => setOrgOpen((o) => !o)} />
          </View>
          {orgOpen && (
            <View style={styles.card}>
              <SearchBox value={orgQuery} onChange={setOrgQuery} placeholder="Find an organisation" />
              <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                <Pressable style={styles.listRow} onPress={() => { setTenantId(""); setOrgOpen(false); }} accessibilityRole="button">
                  <Text style={styles.body}>All organisations</Text>
                </Pressable>
                {matchOrganisations(orgs, orgQuery).map((o) => (
                  <Pressable key={o.id} style={styles.listRow} onPress={() => { setTenantId(o.id); setOrgOpen(false); }} accessibilityRole="button">
                    <Text style={[styles.body, o.id === tenantId && styles.bold]}>{o.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}
        </>
      )}

      {section === "overview" && <OverviewSection token={token} query={query} />}
      {section === "security" && <SecuritySection token={token} query={query} />}
      {section === "devices" && <DevicesSection token={token} query={query} />}
      {section === "geo" && <GeoSection token={token} query={query} />}
      {section === "sessions" && <SessionsSection token={token} query={query} />}
      {section === "events" && <EventsSection token={token} query={query} />}
      {section === "settings" && <SettingsSection token={token} />}
    </Screen>
  );
}

function OverviewSection({ token, query }: SectionProps) {
  const { data, loading } = useLoaded(() => (token ? getPlatformLoginOverview(token, query) : Promise.resolve(null)), [token, query]);
  if (loading && !data) return <ActivityIndicator color={colors.primary} />;
  if (!data) return <Text style={styles.muted}>No figures yet.</Text>;
  const k = data.kpis;
  const peak = Math.max(1, ...data.series.map((p) => Math.max(p.logins, p.failures)));
  const activePeak = Math.max(1, ...data.series.map((p) => p.active));
  const first = data.series[0]?.day;
  const last = data.series[data.series.length - 1]?.day;
  const short = (d?: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-ZA", { day: "numeric", month: "short" }) : "");
  return (
    <View style={styles.stack}>
      <View style={styles.kpis}>
        <Kpi label="Sign-ins" value={k.logins.toLocaleString()} hint={`${changeLabel(changeFraction(k.logins, k.previous.logins), k.logins)} vs the period before`} />
        <Kpi label="Failed attempts" value={k.failures.toLocaleString()} hint={`${changeLabel(changeFraction(k.failures, k.previous.failures), k.failures)} vs the period before`} />
        <Kpi label="Success rate" value={pct(k.successRate)} hint={`${rateChangeLabel(k.successRate, k.previous.successRate)} vs the period before`} />
        <Kpi label="Accounts locked" value={String(k.lockouts)} hint={`${k.resets} password resets asked`} />
        <Kpi label="Active today" value={k.dau.toLocaleString()} hint="last 24 hours" />
        <Kpi label="Active this week" value={k.wau.toLocaleString()} />
        <Kpi label="Active this month" value={k.mau.toLocaleString()} />
        <Kpi label="People in this range" value={k.uniqueUsers.toLocaleString()} />
      </View>
      <Text style={styles.h2}>Sign-ins and failures</Text>
      <View style={styles.card}>
        <View style={styles.bars} accessibilityLabel="Sign-ins and failures per day">
          {data.series.map((p) => (
            <View key={p.day} style={styles.pair}>
              <View style={[styles.barCol, { height: `${Math.max(3, (p.logins / peak) * 100)}%` }]} />
              <View style={[styles.barCol, { height: `${Math.max(3, (p.failures / peak) * 100)}%`, backgroundColor: colors.destructive }]} />
            </View>
          ))}
        </View>
        <View style={styles.axis}>
          <Text style={styles.muted}>{short(first)}</Text>
          <Text style={styles.muted}>{short(last)}</Text>
        </View>
        <Text style={styles.muted}>Blue: signed in. Red: failed.</Text>
      </View>
      <Text style={styles.h2}>Active people per day</Text>
      <View style={styles.card}>
        <View style={styles.bars} accessibilityLabel="Active people per day">
          {data.series.map((p) => <View key={p.day} style={[styles.barCol, { height: `${Math.max(3, (p.active / activePeak) * 100)}%` }]} />)}
        </View>
      </View>
    </View>
  );
}

function SecuritySection({ token, query }: SectionProps) {
  const { data, loading } = useLoaded(() => (token ? getPlatformLoginSecurity(token, query) : Promise.resolve(null)), [token, query]);
  if (loading && !data) return <ActivityIndicator color={colors.primary} />;
  if (!data) return <Text style={styles.muted}>No figures yet.</Text>;
  return (
    <View style={styles.stack}>
      <Note text={coverageNote(data.days, data.effectiveDays, data.retentionDays)} />
      <View style={styles.kpis}>
        <Kpi label="Suspicious addresses" value={String(data.suspiciousIps)} hint="many failures or many accounts tried" />
        <Kpi label="No such account" value={data.unknownEmail.attempts.toLocaleString()} hint={`${data.unknownEmail.distinctTargets} different addresses`} />
        <Kpi label="Accounts locked" value={String(data.lockouts)} hint={`${data.lockedRejected} refused while locked`} />
        <Kpi label="Reused session tokens" value={String(data.refreshReuse.count)} hint="possible stolen session" />
      </View>
      <Text style={styles.h2}>Addresses with failed sign-ins</Text>
      {data.topIps.length === 0 && <Text style={styles.muted}>No failed sign-ins in this period.</Text>}
      {data.topIps.map((r) => (
        <View key={r.ip} style={[styles.card, r.suspicious && { borderColor: colors.destructive }]}>
          <View style={styles.row}>
            <Text style={[styles.cardTitle, { flex: 1 }]}>{r.ip}</Text>
            {r.suspicious && <Text style={styles.error}>Suspicious</Text>}
          </View>
          <Text style={styles.muted}>
            {r.failures} failed · {r.targets} accounts tried · {r.successes} signed in{r.country ? ` · ${countryName(r.country)}` : ""}
          </Text>
          {r.lastSeen ? <Text style={styles.muted}>Last seen {logTime(r.lastSeen)}</Text> : null}
        </View>
      ))}
      <Text style={styles.h2}>Why sign-ins failed</Text>
      <View style={styles.card}>
        <BarRows rows={data.failureReasons.map((r) => ({ label: reasonLabel(r.reason), value: r.count, tone: "warn" as const }))} />
      </View>
      <Text style={styles.h2}>Password resets</Text>
      <View style={styles.card}>
        <BarRows rows={[{ label: "Asked for", value: data.resets.requested }, { label: "Completed", value: data.resets.completed }, { label: "Wrong code entered", value: data.resets.otpFailed, tone: "warn" as const }]} />
      </View>
      <Text style={styles.h2}>Accounts close to locking, or locked</Text>
      {data.atRiskAccounts.length === 0 && <Text style={styles.muted}>No account has four or more failed attempts in a row.</Text>}
      {data.atRiskAccounts.map((a) => (
        <View key={a.userId} style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.cardTitle, { flex: 1 }]}>{a.name}</Text>
            <Text style={a.lockedAt ? styles.error : styles.muted}>{a.lockedAt ? "Locked" : "At risk"}</Text>
          </View>
          <Text style={styles.muted}>{a.email} · {a.tenantName} · {a.failedCount} failed</Text>
        </View>
      ))}
      {data.refreshReuse.recent.length > 0 && (
        <>
          <Text style={styles.h2}>Reused session tokens</Text>
          {data.refreshReuse.recent.map((r) => (
            <View key={`${r.at}-${r.userId}`} style={styles.card}>
              <Text style={styles.body}>{r.name ?? "Unknown person"}{r.tenantName ? ` at ${r.tenantName}` : ""}</Text>
              <Text style={styles.muted}>{logTime(r.at)} · {r.ip ?? "unknown address"}{r.country ? ` (${countryName(r.country)})` : ""}. Their session was ended.</Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function DevicesSection({ token, query }: SectionProps) {
  const { data, loading } = useLoaded(() => (token ? getPlatformLoginDevices(token, query) : Promise.resolve(null)), [token, query]);
  if (loading && !data) return <ActivityIndicator color={colors.primary} />;
  if (!data) return <Text style={styles.muted}>No figures yet.</Text>;
  const max = Math.max(0, ...data.heatmap.flat());
  const heatTone = ["transparent", colors.muted, colors.border, colors.primary, colors.primary];
  return (
    <View style={styles.stack}>
      <Note text={coverageNote(data.days, data.effectiveDays, data.retentionDays)} />
      <Text style={styles.h2}>Browser or app</Text>
      <View style={styles.card}>
        <BarRows rows={rows(data.client.map((c) => ({ ...c, label: c.label === "app" ? "Phone app" : c.label === "web" ? "Web browser" : "Other" })))} />
      </View>
      <Text style={styles.h2}>Device type</Text>
      <View style={styles.card}><BarRows rows={rows(data.deviceClass.map((c) => ({ ...c, label: roleLabel(c.label) })))} /></View>
      <Text style={styles.h2}>Browsers</Text>
      <View style={styles.card}><BarRows rows={rows(data.browsers)} /></View>
      <Text style={styles.h2}>Operating systems</Text>
      <View style={styles.card}><BarRows rows={rows(data.os)} /></View>
      <Text style={styles.h2}>When people sign in</Text>
      <View style={styles.card}>
        {data.heatmap.map((row, d) => (
          <View key={WEEKDAYS[d]} style={styles.heatRow}>
            <Text style={styles.heatDay}>{WEEKDAYS[d]}</Text>
            {row.map((count, h) => <View key={h} style={[styles.heatCell, { backgroundColor: heatTone[heatLevel(count, max)], opacity: heatLevel(count, max) === 3 ? 0.7 : 1 }]} />)}
          </View>
        ))}
        <Text style={styles.muted}>Hours 00 to 23, left to right, in South African time.</Text>
      </View>
    </View>
  );
}

function GeoSection({ token, query }: SectionProps) {
  const { data, loading } = useLoaded(() => (token ? getPlatformLoginGeo(token, query) : Promise.resolve(null)), [token, query]);
  if (loading && !data) return <ActivityIndicator color={colors.primary} />;
  if (!data) return <Text style={styles.muted}>No figures yet.</Text>;
  return (
    <View style={styles.stack}>
      <Note text={coverageNote(data.days, data.effectiveDays, data.retentionDays)} />
      {!data.available && <Note text="Places are not available: no location database is set up on the server. See Settings." />}
      <Text style={styles.h2}>Countries</Text>
      <View style={styles.card}>
        <BarRows rows={data.countries.map((c) => ({ label: `${countryName(c.code)} · ${c.logins} in, ${c.failures} failed`, value: c.logins + c.failures }))} />
      </View>
      <Text style={styles.h2}>Cities</Text>
      <View style={styles.card}>
        <BarRows rows={data.cities.map((c) => ({ label: placeLabel(c.country, c.city), value: c.count }))} />
        {data.unlocated > 0 && <Text style={styles.muted}>{data.unlocated.toLocaleString()} attempts could not be placed.</Text>}
      </View>
    </View>
  );
}

function SessionsSection({ token, query }: SectionProps) {
  const { data, loading } = useLoaded(() => (token ? getPlatformLoginSessions(token, query) : Promise.resolve(null)), [token, query]);
  if (loading && !data) return <ActivityIndicator color={colors.primary} />;
  if (!data) return <Text style={styles.muted}>No figures yet.</Text>;
  return (
    <View style={styles.stack}>
      <Note text={coverageNote(data.days, data.effectiveDays, data.retentionDays)} />
      <View style={styles.kpis}>
        <Kpi label="Signed in now" value={data.active.toLocaleString()} hint="not ended or expired" />
        <Kpi label="Ended by signing out" value={data.length.signedOut.toLocaleString()} />
        <Kpi label="Never signed out" value={data.length.neverSignedOut.toLocaleString()} hint="expired or left open" />
      </View>
      <Text style={styles.h2}>How long sessions last</Text>
      <View style={styles.card}><BarRows rows={data.length.buckets.map((b) => ({ label: b.label, value: b.count }))} /></View>
      <Text style={styles.h2}>Signed in now, by role</Text>
      <View style={styles.card}><BarRows rows={data.activeByRole.map((r) => ({ label: roleLabel(r.role), value: r.count }))} /></View>
      <Text style={styles.h2}>Newest sessions</Text>
      {data.recent.map((s, i) => (
        <View key={`${s.since}-${i}`} style={styles.card}>
          <Text style={styles.cardTitle}>{s.name}</Text>
          <Text style={styles.muted}>{roleLabel(s.role)} at {s.tenantName}</Text>
          <Text style={styles.muted}>{s.client === "app" ? "Phone app" : deviceLine(s.browser, s.os)} · {s.ip ?? "-"} · {logTime(s.since)}</Text>
        </View>
      ))}
    </View>
  );
}

function EventsSection({ token, query }: SectionProps) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [event, setEvent] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const full = useMemo(() => ({ ...query, event: event || undefined, q: debounced, page, pageSize: 25 }), [query, event, debounced, page]);
  const { data, loading } = useLoaded(() => (token ? listPlatformLoginEvents(token, full) : Promise.resolve(null)), [token, full]);

  async function exportCsv() {
    if (!token) return;
    try {
      const uri = await exportPlatformLoginEventsCsv(token, full);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle: "Sign-in events", UTI: "public.comma-separated-values-text" });
      } else {
        appAlert("Export ready", "Sharing isn't available on this device.");
      }
    } catch (e) {
      appAlert("Could not export", e instanceof Error ? e.message : "Please try again.");
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <View style={styles.stack}>
      <SearchBox value={q} onChange={setQ} placeholder="Find by person, organisation, address or city" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {EVENT_OPTIONS.map((o) => <Chip key={o.value} on={event === o.value} label={o.label} onPress={() => { setEvent(o.value); setPage(1); }} />)}
      </ScrollView>
      <Button variant="outline" onPress={exportCsv} icon={<Ionicons name="document-text-outline" size={18} color={colors.foreground} />}>
        Export CSV
      </Button>
      {data && <Note text={coverageNote(data.days, data.effectiveDays, data.retentionDays)} />}
      {loading && !data ? <ActivityIndicator color={colors.primary} /> : (
        <>
          {(data?.items ?? []).map((e: LoginEventRow) => (
            <View key={e.id} style={styles.card}>
              <View style={styles.row}>
                <Text style={[styles.muted, { flex: 1 }]}>{logTime(e.at)}</Text>
                <Text style={[styles.muted, e.event === "login_success" ? { color: colors.success } : (e.event.includes("fail") || e.event.includes("lock") || e.event.includes("reuse")) && { color: colors.destructive }]}>
                  {eventLabel(e.event)}{e.reason ? ` · ${reasonLabel(e.reason)}` : ""}
                </Text>
              </View>
              <Text style={styles.cardTitle}>{e.name ?? "Unknown person"}</Text>
              <Text style={styles.muted}>
                {[e.tenantName, e.client === "app" ? "Phone app" : deviceLine(e.browser, e.os), e.ip, placeLabel(e.country, e.city)].filter((v) => v && v !== "-").join(" · ")}
              </Text>
            </View>
          ))}
          {(data?.items.length ?? 0) === 0 && <Text style={styles.muted}>No events match.</Text>}
          <View style={styles.row}>
            <Text style={[styles.muted, { flex: 1 }]}>{data ? `Page ${page} of ${pages} · ${data.total.toLocaleString()} events` : ""}</Text>
            <Button variant="outline" disabled={page <= 1} onPress={() => setPage((n) => n - 1)}>Previous</Button>
            <Button variant="outline" disabled={page >= pages} onPress={() => setPage((n) => n + 1)}>Next</Button>
          </View>
        </>
      )}
    </View>
  );
}

function SettingsSection({ token }: { token: string | null }) {
  const { data, loading } = useLoaded(() => (token ? getPlatformLoginSettings(token) : Promise.resolve(null)), [token]);
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <ActivityIndicator color={colors.primary} />;
  if (!data) return <Text style={styles.muted}>Settings are not available.</Text>;
  const current = saved ?? data.retentionDays;

  async function save(days: number) {
    if (!token) return;
    setBusy(true);
    try {
      const result = await savePlatformLoginSettings(token, days);
      setSaved(result.retentionDays);
      appAlert("Saved", `Detailed sign-in records are kept for ${RETENTION_LABEL[result.retentionDays]}.`);
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function choose(days: number) {
    if (days === current || busy) return;
    if (days < current) {
      appAlert(
        `Keep detailed records for ${RETENTION_LABEL[days]}?`,
        "Detailed sign-in records older than that are deleted during the next nightly clean-up. Daily totals are kept, so the trend charts are not affected.",
        [{ text: "Cancel", style: "cancel" }, { text: "Shorten", style: "destructive", onPress: () => void save(days) }],
      );
      return;
    }
    void save(days);
  }

  return (
    <View style={styles.stack}>
      <Text style={styles.h2}>How long detailed records are kept</Text>
      <Text style={styles.muted}>
        Each sign-in is stored with the address it came from, the device and the place. These records are personal information, so they are deleted after this time. Daily totals are kept for good so the trends stay.
      </Text>
      <View style={styles.row}>
        {data.options.map((d) => <Chip key={d} on={current === d} label={RETENTION_LABEL[d] ?? `${d} days`} onPress={() => choose(d)} />)}
      </View>
      <Text style={styles.muted}>
        {data.rawEvents.toLocaleString()} detailed records stored{data.oldestEvent ? `, the oldest from ${logTime(data.oldestEvent)}` : ""}.
      </Text>
      <Text style={styles.h2}>Places</Text>
      <Text style={styles.muted}>
        {data.geoAvailable
          ? "A location database is set up. Each sign-in is placed by country and city when it happens."
          : "No location database is set up on the server. Set GEOIP_DATABASE_PATH to a DB-IP Lite City or GeoLite2 City file to see countries and cities."}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.sm },
    row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    chipTextOn: { color: colors.white },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: typography.body, color: colors.foreground, backgroundColor: colors.card },
    card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.card, padding: spacing.md, gap: spacing.xs },
    note: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm },
    cardTitle: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    h2: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground, marginTop: spacing.sm },
    body: { fontSize: typography.body, color: colors.foreground },
    bold: { fontWeight: "800" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    error: { fontSize: typography.small, fontWeight: "700", color: colors.destructive },
    kpis: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    kpi: { flexGrow: 1, flexBasis: "45%", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.card, padding: spacing.md },
    kpiLabel: { fontSize: typography.tiny, fontWeight: "700", color: colors.mutedForeground, textTransform: "uppercase" },
    kpiValue: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
    listRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
    bars: { flexDirection: "row", alignItems: "flex-end", gap: 1, height: 90 },
    pair: { flex: 1, flexDirection: "row", alignItems: "flex-end", gap: 1, height: "100%" },
    barCol: { flex: 1, backgroundColor: colors.primary, borderRadius: 2, minHeight: 2 },
    axis: { flexDirection: "row", justifyContent: "space-between" },
    heatRow: { flexDirection: "row", alignItems: "center", gap: 1, marginBottom: 1 },
    heatDay: { width: 30, fontSize: typography.tiny, color: colors.mutedForeground },
    heatCell: { flex: 1, height: 14, borderRadius: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  }),
);
