import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { BarRows } from "@/components/PlatformHomeKit";
import { useSmartClean } from "@/features/store";
import {
  getPlatformQrAudience,
  getPlatformQrCategories,
  getPlatformQrCode,
  getPlatformQrCodes,
  getPlatformQrCoverage,
  getPlatformQrEvents,
  getPlatformQrExport,
  getPlatformQrFailures,
  getPlatformQrOrganisations,
  getPlatformQrOverview,
  getPlatformQrSettings,
  getPlatformQrSites,
  getPlatformQrTimes,
  listPlatformOrganisations,
  savePlatformQrSettings,
  type QrCodeRow,
  type QrCount,
  type QrCoverageItem,
  type QrDay,
  type QrMeta,
  type QrQuery,
  type QrRankRow,
  type QrScanRow,
} from "@/api/client";
import { LOGIN_RANGES, countryName } from "@/domain/loginInsights";
import { WEEKDAYS, changeLabel, heatLevel, logTime, matchOrganisations, pct } from "@/domain/notificationInsights";
import { QR_KINDS, hourLabel, qrActionLabel, qrKindLabel, qrWord } from "@/domain/qrInsights";
import { shareTable, type TableFormat } from "@/services/shareTable";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

type Section =
  | "overview" | "organisations" | "sites" | "categories" | "codes" | "coverage"
  | "times" | "failures" | "audience" | "log" | "settings";
type Glyph = keyof typeof Ionicons.glyphMap;
const SECTIONS: { value: Section; label: string; icon: Glyph }[] = [
  { value: "overview", label: "Overview", icon: "grid-outline" },
  { value: "organisations", label: "Organisations", icon: "business-outline" },
  { value: "sites", label: "Sites", icon: "location-outline" },
  { value: "categories", label: "Categories", icon: "shapes-outline" },
  { value: "codes", label: "Codes", icon: "qr-code-outline" },
  { value: "coverage", label: "Unused codes", icon: "eye-off-outline" },
  { value: "times", label: "Times", icon: "time-outline" },
  { value: "failures", label: "Failures", icon: "warning-outline" },
  { value: "audience", label: "Audience", icon: "people-outline" },
  { value: "log", label: "Scan log", icon: "list-outline" },
  { value: "settings", label: "Settings", icon: "options-outline" },
];
const PAGE_SIZE = 25;

type Props = { token: string; query: QrQuery };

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

function Kpi({ label, value, hint, icon }: { label: string; value: string; hint?: string; icon?: Glyph }) {
  return (
    <View style={styles.kpi}>
      <View style={styles.kpiHead}>
        <Text style={styles.kpiLabel}>{label}</Text>
        {icon ? (
          <View style={styles.kpiIcon}>
            <Ionicons name={icon} size={16} color={colors.primary} />
          </View>
        ) : null}
      </View>
      <Text style={styles.kpiValue}>{value}</Text>
      {hint ? <Text style={styles.muted}>{hint}</Text> : null}
    </View>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.panelTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  if (!rows.length) return <Text style={styles.muted}>Nothing in this period.</Text>;
  // BarRows keys on the label, so two codes with one name are numbered.
  const seen = new Map<string, number>();
  const unique = rows.map((r) => {
    const n = (seen.get(r.label) ?? 0) + 1;
    seen.set(r.label, n);
    return n > 1 ? { ...r, label: `${r.label} (${n})` } : r;
  });
  return <BarRows rows={unique} />;
}

const counts = (items: QrCount[], label: (v: string) => string = qrWord) => items.map((c) => ({ label: label(c.label), value: c.count }));

const dayText = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });

function Blank({ title, text }: { title: string; text?: string }) {
  return (
    <View style={styles.blank}>
      <View style={styles.blankIcon}>
        <Ionicons name="qr-code-outline" size={26} color={colors.primary} />
      </View>
      <Text style={styles.cardTitle}>{title}</Text>
      {text ? <Text style={[styles.muted, styles.centred]}>{text}</Text> : null}
    </View>
  );
}

function Coverage({ meta }: { meta: QrMeta }) {
  return (
    <Text style={styles.muted}>
      {meta.trackingSince ? `Scans have been recorded since ${dayText(meta.trackingSince)}. Nothing before that is known.` : "No scans have been recorded yet."}
      {meta.approximate ? ` Records older than ${meta.retentionDays} days are kept as daily counts only, so unique scanners and breakdowns cover less than the full range.` : ""}
    </Text>
  );
}

function Trend({ days }: { days: QrDay[] }) {
  const peak = Math.max(1, ...days.map((d) => d.scans));
  return (
    <View>
      <View style={styles.bars} accessibilityLabel={`Scans per day, ${days.reduce((s, d) => s + d.scans, 0)} in total`}>
        {days.map((d) => <View key={d.day} style={[styles.barCol, { height: `${Math.max(2, (d.scans / peak) * 100)}%` }]} />)}
      </View>
      <View style={styles.axis}>
        <Text style={styles.muted}>{days[0] ? dayText(days[0].day) : ""}</Text>
        <Text style={styles.muted}>Peak {peak}</Text>
        <Text style={styles.muted}>{days.length ? dayText(days[days.length - 1].day) : ""}</Text>
      </View>
    </View>
  );
}

function useLoaded<T>(load: () => Promise<T>, deps: unknown[]) {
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

function Waiting({ loading }: { loading: boolean }) {
  return loading ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.muted}>No figures yet.</Text>;
}

/** Search text that settles after a pause, with the page going back to the first on any change. */
function useListState(deps: unknown[]) {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setPage(1), [q, ...deps]);
  return { search, setSearch, q, page, setPage };
}

function Pager({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <View style={styles.row}>
      <Text style={[styles.muted, { flex: 1 }]}>Page {page} of {pages} · {total.toLocaleString()} found</Text>
      <Button variant="outline" disabled={page <= 1} onPress={() => onPage(page - 1)}>Previous</Button>
      <Button variant="outline" disabled={page >= pages} onPress={() => onPage(page + 1)}>Next</Button>
    </View>
  );
}

function Exports<T>({ token, table, query, title, header, row }: {
  token: string;
  table: string;
  query: QrQuery;
  title: string;
  header: string[];
  row: (item: T) => (string | number)[];
}) {
  const { state } = useSmartClean();
  const [busy, setBusy] = useState<TableFormat | null>(null);
  async function run(format: TableFormat) {
    setBusy(format);
    try {
      const data = await getPlatformQrExport<T>(token, table, query);
      if (!data.items.length) {
        appAlert("Nothing to export", "No rows match.");
        return;
      }
      await shareTable(format, {
        filename: `qr-${table}-${query.days}-days`,
        title: `${title}, last ${query.days} days`,
        organisation: state.tenant?.name ?? "Šoma360",
        color: colors.primary,
        sheetName: "QR scans",
        header,
        rows: data.items.map(row),
      });
    } catch (e) {
      appAlert("Could not export", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <View style={styles.row}>
      {(["csv", "xlsx", "pdf"] as const).map((f) => (
        <Button key={f} variant="outline" loading={busy === f} disabled={busy !== null} onPress={() => void run(f)}>
          {f === "xlsx" ? "Excel" : f.toUpperCase()}
        </Button>
      ))}
    </View>
  );
}

/**
 * QR code analytics on the phone: every scan across every organisation, with the same sections and figures as the
 * web console's QR codes tab. Platform operators only.
 */
export default function PlatformQrScreen() {
  useThemeVersion();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [section, setSection] = useState<Section>("overview");
  const [days, setDays] = useState(30);
  const [tenantId, setTenantId] = useState("");
  const [site, setSite] = useState<{ id: string; name: string } | null>(null);
  const [kind, setKind] = useState("");
  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  const [open, setOpen] = useState<"org" | "kind" | null>(null);
  const [orgQuery, setOrgQuery] = useState("");
  const query = useMemo<QrQuery>(() => ({ days, tenantId: tenantId || undefined, siteId: site?.id, kind: kind || undefined }), [days, tenantId, site, kind]);

  useEffect(() => {
    if (!token) return;
    listPlatformOrganisations(token, 1, 100)
      .then((r) => setOrgs(r.items.map((o) => ({ id: o.id, name: o.name }))))
      .catch(() => setOrgs([]));
  }, [token]);

  const pickOrg = (id: string) => {
    setTenantId(id);
    setSite(null);
    setOpen(null);
  };
  const props = token ? { token, query } : null;

  return (
    <Screen title="QR codes">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {SECTIONS.map((s) => {
          const on = section === s.value;
          return (
            <Pressable
              key={s.value}
              onPress={() => setSection(s.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.tab, on && styles.tabOn]}
            >
              <Ionicons name={s.icon} size={16} color={on ? colors.white : colors.mutedForeground} />
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{s.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {section !== "settings" && (
        <>
          <View style={styles.segment}>
            {LOGIN_RANGES.map((d) => (
              <Pressable
                key={d}
                onPress={() => setDays(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: days === d }}
                style={[styles.segmentItem, days === d && styles.segmentItemOn]}
              >
                <Text style={[styles.chipText, days === d && styles.segmentTextOn]}>{d === 365 ? "1 year" : `${d} days`}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Chip on={open === "org" || !!tenantId} label={orgs.find((o) => o.id === tenantId)?.name ?? "All organisations"} onPress={() => setOpen((o) => (o === "org" ? null : "org"))} />
            <Chip on={open === "kind" || !!kind} label={kind ? qrKindLabel(kind) : "All kinds of code"} onPress={() => setOpen((o) => (o === "kind" ? null : "kind"))} />
            {site && <Chip on label={`${site.name} only (clear)`} onPress={() => setSite(null)} />}
          </View>
          {open && (
            <View style={styles.card}>
              {open === "org" && <SearchBox value={orgQuery} onChange={setOrgQuery} placeholder="Find an organisation" />}
              <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {(open === "org"
                  ? [{ id: "", name: "All organisations" }, ...matchOrganisations(orgs, orgQuery)]
                  : [{ id: "", name: "All kinds of code" }, ...Object.entries(QR_KINDS).map(([id, name]) => ({ id, name }))]
                ).map((o) => (
                  <Pressable
                    key={o.id}
                    style={styles.listRow}
                    accessibilityRole="button"
                    onPress={() => {
                      if (open === "org") pickOrg(o.id);
                      else {
                        setKind(o.id);
                        setOpen(null);
                      }
                    }}
                  >
                    <Text style={[styles.body, o.id === (open === "org" ? tenantId : kind) && styles.bold]}>{o.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}
        </>
      )}

      {props && section === "overview" && <Overview {...props} />}
      {props && section === "organisations" && (
        <Ranking key="organisations" {...props} by="organisations" onOpen={(r) => { pickOrg(r.tenantId); setSection("sites"); }} />
      )}
      {props && section === "sites" && (
        <Ranking key="sites" {...props} by="sites" onOpen={(r) => { setSite(r.siteId ? { id: r.siteId, name: r.site ?? "Site" } : null); setSection("codes"); }} />
      )}
      {props && section === "categories" && <Categories {...props} onOpen={(k) => { setKind(k); setSection("codes"); }} />}
      {props && section === "codes" && <Codes {...props} />}
      {props && section === "coverage" && <Unused {...props} />}
      {props && section === "times" && <Times {...props} />}
      {props && section === "failures" && <Failures {...props} />}
      {props && section === "audience" && <Audience {...props} />}
      {props && section === "log" && <Log {...props} />}
      {token && section === "settings" && <Settings token={token} />}
    </Screen>
  );
}

function Overview({ token, query }: Props) {
  const { data, loading } = useLoaded(() => getPlatformQrOverview(token, query), [token, query]);
  if (!data) return <Waiting loading={loading} />;
  if (!data.trackingSince)
    return (
      <Blank
        title="No scans yet"
        text="As soon as someone scans a code, scan volume, success rate, busiest kinds and the daily trend show here."
      />
    );
  return (
    <View style={styles.stack}>
      <View style={styles.card}>
        <Text style={styles.muted}>Scans in this period</Text>
        <Text style={styles.hero}>{data.scans.toLocaleString()}</Text>
        <Text style={styles.muted}>{changeLabel(data.change, data.scans)} vs the period before</Text>
        <Trend days={data.trend} />
      </View>
      <View style={styles.kpis}>
        <Kpi icon="trending-up-outline" label="Scans per day" value={data.perDay.toLocaleString()} />
        <Kpi icon="people-outline" label="Unique scanners" value={data.uniqueScanners.toLocaleString()} hint="different people or browsers" />
        <Kpi icon="checkmark-circle-outline" label="Success rate" value={pct(data.successRate)} />
        <Kpi icon="close-circle-outline" label="Refused" value={data.refused.toLocaleString()} hint="refused or not recognised" />
        <Kpi icon="qr-code-outline" label="Codes in use" value={data.activeCodes.toLocaleString()} />
        <Kpi icon="business-outline" label="Organisations scanning" value={data.activeOrganisations.toLocaleString()} />
        <Kpi icon="location-outline" label="Sites scanning" value={data.activeSites.toLocaleString()} />
        <Kpi icon="link-outline" label="Link opens" value={data.linkOpens.toLocaleString()} hint="shared links, not scans" />
      </View>
      <Panel title="Busiest kinds of code">
        <Bars rows={data.topKinds.map((k) => ({ label: qrKindLabel(k.kind), value: k.scans }))} />
      </Panel>
    </View>
  );
}

function Ranking({ token, query, by, onOpen }: Props & { by: "organisations" | "sites"; onOpen: (row: QrRankRow) => void }) {
  const sites = by === "sites";
  const { search, setSearch, q, page, setPage } = useListState([query]);
  const full = useMemo(() => ({ ...query, q: q || undefined }), [query, q]);
  const { data, loading } = useLoaded(
    () => (sites ? getPlatformQrSites : getPlatformQrOrganisations)(token, { ...full, page, pageSize: PAGE_SIZE }),
    [token, full, page, by],
  );
  return (
    <View style={styles.stack}>
      {data && <Coverage meta={data} />}
      <SearchBox value={search} onChange={setSearch} placeholder={sites ? "Find a site or organisation" : "Find an organisation"} />
      <Exports<QrRankRow>
        token={token}
        table={by}
        query={full}
        title={`QR scans by ${sites ? "site" : "organisation"}`}
        header={[...(sites ? ["Site"] : []), "Organisation", "Scans", "Per day", "Change", "Unique scanners", "Codes", "Codes scanned", "Scans per code", "Busiest kind", "Refused", "Link opens", "Last scan"]}
        row={(r) => [...(sites ? [r.site ?? ""] : []), r.organisation, r.scans, r.perDay, changeLabel(r.change, r.scans), r.uniqueScanners, r.codes, r.activeCodes, r.perActiveCode ?? "-", qrKindLabel(r.topKind), r.refused, r.linkOpens, r.lastScan ?? "-"]}
      />
      {!data ? <Waiting loading={loading} /> : (
        <>
          {data.items.map((r) => (
            <Pressable key={r.siteId ?? r.tenantId} style={styles.card} onPress={() => onOpen(r)} accessibilityRole="button">
              <Text style={styles.cardTitle}>{sites ? r.site : r.organisation}{r.event ? " (event)" : ""}</Text>
              {sites && <Text style={styles.muted}>{r.organisation}</Text>}
              <Text style={styles.body}>{r.scans.toLocaleString()} scans · {r.perDay} a day · {changeLabel(r.change, r.scans)}</Text>
              <Text style={styles.muted}>{r.uniqueScanners} unique · {r.activeCodes} of {r.codes} codes scanned · {r.perActiveCode ?? "-"} per code</Text>
              <Text style={styles.muted}>Busiest: {qrKindLabel(r.topKind)} · Last scan: {r.lastScan ? dayText(r.lastScan) : "never"}</Text>
            </Pressable>
          ))}
          {!data.items.length && <Text style={styles.muted}>Nothing matches.</Text>}
          <Pager page={page} total={data.total} onPage={setPage} />
        </>
      )}
    </View>
  );
}

function Categories({ token, query, onOpen }: Props & { onOpen: (kind: string) => void }) {
  const { data, loading } = useLoaded(() => getPlatformQrCategories(token, query), [token, query]);
  if (!data) return <Waiting loading={loading} />;
  const days = [...new Set(data.trend.map((d) => d.day))];
  return (
    <View style={styles.stack}>
      <Coverage meta={data} />
      {data.items.map((r) => (
        <Pressable key={r.kind} style={styles.card} onPress={() => onOpen(r.kind)} accessibilityRole="button">
          <Text style={styles.cardTitle}>{qrKindLabel(r.kind)}</Text>
          <Text style={styles.body}>{r.scans.toLocaleString()} scans · {pct(r.share)} of all · {changeLabel(r.change, r.scans)}</Text>
          <Text style={styles.muted}>{r.uniqueScanners} unique · {r.guests + r.customers} guest · {r.staff} staff</Text>
          <Text style={styles.muted}>{r.converted} led to an action ({pct(r.conversionRate)}) · {r.refused} refused · {r.linkOpens} link opens</Text>
          {r.scans > 0 && <Trend days={days.map((day) => ({ day, scans: data.trend.find((t) => t.day === day && t.kind === r.kind)?.scans ?? 0 }))} />}
        </Pressable>
      ))}
      {!data.items.length && <Text style={styles.muted}>Nothing in this period.</Text>}
    </View>
  );
}

function Codes({ token, query }: Props) {
  const { search, setSearch, q, page, setPage } = useListState([query]);
  const [open, setOpen] = useState<QrCodeRow | null>(null);
  useEffect(() => setOpen(null), [query]);
  const full = useMemo(() => ({ ...query, q: q || undefined }), [query, q]);
  const { data, loading } = useLoaded(() => getPlatformQrCodes(token, { ...full, page, pageSize: PAGE_SIZE }), [token, full, page]);
  if (open) return <CodeDetail token={token} query={query} code={open} onBack={() => setOpen(null)} />;
  return (
    <View style={styles.stack}>
      {data && <Coverage meta={data} />}
      <SearchBox value={search} onChange={setSearch} placeholder="Find a code, site or organisation" />
      <Exports<QrCodeRow>
        token={token}
        table="codes"
        query={full}
        title="QR scans by code"
        header={["Code", "Kind", "Organisation", "Site", "Scans", "Per day", "Unique scanners", "Refused", "Link opens", "Last scan"]}
        row={(r) => [r.label, qrKindLabel(r.kind), r.organisation ?? "-", r.site ?? "-", r.scans, r.perDay, r.uniqueScanners, r.refused, r.linkOpens, r.lastScan]}
      />
      {!data ? <Waiting loading={loading} /> : (
        <>
          {data.items.map((r) => (
            <Pressable key={`${r.kind}-${r.ref}-${r.tenantId}`} style={styles.card} onPress={() => setOpen(r)} accessibilityRole="button">
              <Text style={styles.cardTitle}>{r.label}</Text>
              <Text style={styles.muted}>{[qrKindLabel(r.kind), r.site, r.organisation].filter(Boolean).join(" · ")}</Text>
              <Text style={styles.body}>{r.scans.toLocaleString()} scans · {r.uniqueScanners} unique · {r.refused} refused</Text>
              <Text style={styles.muted}>Last scan {dayText(r.lastScan)}</Text>
            </Pressable>
          ))}
          {!data.items.length && <Text style={styles.muted}>Nothing matches.</Text>}
          <Pager page={page} total={data.total} onPage={setPage} />
        </>
      )}
    </View>
  );
}

function CodeDetail({ token, query, code, onBack }: Props & { code: QrCodeRow; onBack: () => void }) {
  const { data, loading } = useLoaded(
    () => getPlatformQrCode(token, code.kind, code.ref, { days: query.days, tenantId: code.tenantId ?? undefined }),
    [token, code, query.days],
  );
  return (
    <View style={styles.stack}>
      <Button variant="outline" onPress={onBack} icon={<Ionicons name="arrow-back" size={18} color={colors.foreground} />}>All codes</Button>
      <Text style={styles.h2}>{code.label}</Text>
      <Text style={styles.muted}>{[qrKindLabel(code.kind), code.site, code.organisation].filter(Boolean).join(" · ")}</Text>
      {!data ? <Waiting loading={loading} /> : (
        <>
          <View style={styles.kpis}>
            <Kpi label="Scans" value={data.trend.reduce((s, d) => s + d.scans, 0).toLocaleString()} />
            <Kpi label="Unique scanners" value={data.uniqueScanners.toLocaleString()} />
          </View>
          <Panel title="Scans per day"><Trend days={data.trend} /></Panel>
          <Panel title="Result"><Bars rows={counts(data.outcomes)} /></Panel>
          <Panel title="What people did"><Bars rows={counts(data.actions, qrActionLabel)} /></Panel>
          <Panel title="Who"><Bars rows={counts(data.actors)} /></Panel>
          <Panel title="Device"><Bars rows={counts(data.devices)} /></Panel>
          <Text style={styles.h2}>Latest scans</Text>
          {data.recent.map((r) => <ScanCard key={r.id} scan={r} />)}
        </>
      )}
    </View>
  );
}

function ScanCard({ scan: r }: { scan: QrScanRow }) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={[styles.muted, { flex: 1 }]}>{logTime(r.at)}</Text>
        <Text style={r.outcome === "ok" ? styles.muted : styles.error}>{qrWord(r.outcome)}{r.reason ? ` · ${r.reason}` : ""}</Text>
      </View>
      <Text style={styles.cardTitle}>{r.label}</Text>
      <Text style={styles.muted}>{[qrKindLabel(r.kind), r.organisation, r.site].filter(Boolean).join(" · ")}</Text>
      <Text style={styles.muted}>
        {[r.name ?? qrWord(r.actor), r.viaQr ? qrActionLabel(r.action) : "Link open", r.os, r.city, r.country && countryName(r.country), r.offline ? "offline" : null]
          .filter((v) => v && v !== "Other")
          .join(" · ")}
      </Text>
    </View>
  );
}

function Unused({ token, query }: Props) {
  const [status, setStatus] = useState("");
  const { search, setSearch, q, page, setPage } = useListState([query, status]);
  const full = useMemo(() => ({ ...query, q: q || undefined, status: status || undefined }), [query, q, status]);
  const { data, loading } = useLoaded(() => getPlatformQrCoverage(token, { ...full, page, pageSize: PAGE_SIZE }), [token, full, page]);
  if (!data) return <Waiting loading={loading} />;
  const stateText = (r: QrCoverageItem) => (r.status === "never" ? "Never scanned" : "Gone quiet");
  return (
    <View style={styles.stack}>
      <Coverage meta={data} />
      <Panel title="Printed codes being used">
        {data.kinds.map((k) => (
          <Text key={k.kind} style={styles.body}>
            {qrKindLabel(k.kind)}: {k.scanned} of {k.issued} scanned ({pct(k.coverage)}), {k.never} never, {k.quiet} quiet
          </Text>
        ))}
        <Text style={styles.muted}>Asset tags are held in the asset register and are not counted here.</Text>
      </Panel>
      <View style={styles.row}>
        <Chip on={status === ""} label="All unused" onPress={() => setStatus("")} />
        <Chip on={status === "never"} label="Never scanned" onPress={() => setStatus("never")} />
        <Chip on={status === "quiet"} label={`Quiet for ${data.quietAfterDays} days`} onPress={() => setStatus("quiet")} />
      </View>
      <SearchBox value={search} onChange={setSearch} placeholder="Find a code, site or organisation" />
      <Exports<QrCoverageItem>
        token={token}
        table="coverage"
        query={full}
        title="Unused QR codes"
        header={["Code", "Kind", "Organisation", "Site", "State", "Last scan"]}
        row={(r) => [r.label, qrKindLabel(r.kind), r.organisation ?? "-", r.site ?? "-", stateText(r), r.lastScan ?? "-"]}
      />
      {data.items.map((r) => (
        <View key={r.ref} style={styles.card}>
          <Text style={styles.cardTitle}>{r.label}</Text>
          <Text style={styles.muted}>{[qrKindLabel(r.kind), r.site, r.organisation].filter(Boolean).join(" · ")}</Text>
          <Text style={styles.muted}>{stateText(r)}{r.lastScan ? ` since ${dayText(r.lastScan)}` : ""}</Text>
        </View>
      ))}
      {!data.items.length && <Text style={styles.muted}>Nothing matches.</Text>}
      <Pager page={page} total={data.total} onPage={setPage} />
    </View>
  );
}

function Times({ token, query }: Props) {
  const { data, loading } = useLoaded(() => getPlatformQrTimes(token, query), [token, query]);
  if (!data) return <Waiting loading={loading} />;
  const max = Math.max(0, ...data.heatmap.flat());
  const tone = ["transparent", colors.muted, colors.border, colors.primary, colors.primary];
  return (
    <View style={styles.stack}>
      <Coverage meta={data} />
      <View style={styles.kpis}>
        <Kpi icon="time-outline" label="Busiest hour" value={data.peakHour === null ? "-" : hourLabel(data.peakHour)} />
        <Kpi icon="trending-up-outline" label="Busiest day" value={data.peakWeekday === null ? "-" : WEEKDAYS[data.peakWeekday]} />
      </View>
      <Panel title="When codes are scanned">
        {data.heatmap.map((row, d) => (
          <View key={WEEKDAYS[d]} style={styles.heatRow}>
            <Text style={styles.heatDay}>{WEEKDAYS[d]}</Text>
            {row.map((n, h) => <View key={h} style={[styles.heatCell, { backgroundColor: tone[heatLevel(n, max)], opacity: heatLevel(n, max) === 3 ? 0.7 : 1 }]} />)}
          </View>
        ))}
        <Text style={styles.muted}>Hours 00 to 23, left to right, in South African time.</Text>
      </Panel>
      <Panel title="By day of the week"><Bars rows={data.byWeekday.map((value, d) => ({ label: WEEKDAYS[d], value }))} /></Panel>
      <Panel title="By hour"><Bars rows={data.byHour.map((value, h) => ({ label: hourLabel(h), value }))} /></Panel>
    </View>
  );
}

function Failures({ token, query }: Props) {
  const { data, loading } = useLoaded(() => getPlatformQrFailures(token, query), [token, query]);
  if (!data) return <Waiting loading={loading} />;
  return (
    <View style={styles.stack}>
      <Coverage meta={data} />
      <View style={styles.kpis}><Kpi icon="warning-outline" label="Scans that failed" value={data.total.toLocaleString()} /></View>
      <Panel title="Why"><Bars rows={data.reasons.map((r) => ({ label: r.label, value: r.count }))} /></Panel>
      <Panel title="Codes that fail most"><Bars rows={data.codes.map((r) => ({ label: `${r.label} (${r.organisation ?? qrKindLabel(r.kind)})`, value: r.count }))} /></Panel>
      <Panel title="Organisations"><Bars rows={data.organisations.map((r) => ({ label: r.label, value: r.count }))} /></Panel>
      <Panel title="Sites"><Bars rows={data.sites.map((r) => ({ label: r.label, value: r.count }))} /></Panel>
    </View>
  );
}

function Audience({ token, query }: Props) {
  const { data, loading } = useLoaded(() => getPlatformQrAudience(token, query), [token, query]);
  if (!data) return <Waiting loading={loading} />;
  return (
    <View style={styles.stack}>
      <Coverage meta={data} />
      {!data.geoAvailable && <Text style={styles.muted}>Places are not available: no location database is set up on the server.</Text>}
      <View style={styles.kpis}>
        <Kpi icon="people-outline" label="Unique scanners" value={data.uniqueScanners.toLocaleString()} />
        <Kpi icon="person-add-outline" label="New" value={data.newScanners.toLocaleString()} />
        <Kpi icon="repeat-outline" label="Returning" value={data.returningScanners.toLocaleString()} />
        <Kpi icon="cloud-offline-outline" label="Scanned offline" value={data.offline.toLocaleString()} hint={pct(data.offlineShare)} />
      </View>
      <Panel title="Who"><Bars rows={counts(data.actors)} /></Panel>
      <Panel title="Where the scan came from"><Bars rows={counts(data.sources)} /></Panel>
      <Panel title="Device type"><Bars rows={counts(data.devices)} /></Panel>
      <Panel title="Operating systems"><Bars rows={counts(data.systems)} /></Panel>
      <Panel title="Browsers"><Bars rows={counts(data.browsers)} /></Panel>
      <Panel title="Countries"><Bars rows={counts(data.countries, (c) => (c === "Unknown" ? c : countryName(c)))} /></Panel>
      <Panel title="Cities"><Bars rows={counts(data.cities)} /></Panel>
    </View>
  );
}

function Log({ token, query }: Props) {
  const [outcome, setOutcome] = useState("");
  const { search, setSearch, q, page, setPage } = useListState([query, outcome]);
  const full = useMemo(() => ({ ...query, q: q || undefined, outcome: outcome || undefined }), [query, q, outcome]);
  const { data, loading } = useLoaded(() => getPlatformQrEvents(token, { ...full, page, pageSize: PAGE_SIZE }), [token, full, page]);
  return (
    <View style={styles.stack}>
      {data && <Coverage meta={data} />}
      <View style={styles.row}>
        {["", "ok", "refused", "unknown"].map((o) => <Chip key={o} on={outcome === o} label={o ? qrWord(o) : "All"} onPress={() => setOutcome(o)} />)}
      </View>
      <SearchBox value={search} onChange={setSearch} placeholder="Find a code, person, place or organisation" />
      <Exports<QrScanRow>
        token={token}
        table="events"
        query={full}
        title="QR scan log"
        header={["When", "Code", "Kind", "Organisation", "Site", "Who", "What", "Result", "Reason", "Device", "City"]}
        row={(r) => [logTime(r.at), r.label, qrKindLabel(r.kind), r.organisation ?? "-", r.site ?? "-", r.name ?? qrWord(r.actor), r.viaQr ? qrActionLabel(r.action) : "Link open", qrWord(r.outcome), r.reason ?? "", r.deviceClass ?? "", r.city ?? ""]}
      />
      {!data ? <Waiting loading={loading} /> : (
        <>
          {data.items.map((r) => <ScanCard key={r.id} scan={r} />)}
          {!data.items.length && <Text style={styles.muted}>No scans match.</Text>}
          <Pager page={page} total={data.total} onPage={setPage} />
        </>
      )}
    </View>
  );
}

function Settings({ token }: { token: string }) {
  const { data, loading } = useLoaded(() => getPlatformQrSettings(token), [token]);
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <Waiting loading={loading} />;
  const current = saved ?? data.retentionDays;
  const label = (d: number) => (d === 365 ? "1 year" : `${d} days`);

  async function save(days: number) {
    setBusy(true);
    try {
      setSaved((await savePlatformQrSettings(token, days)).retentionDays);
      appAlert("Saved", `Each scan record is kept for ${label(days)}.`);
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function choose(days: number) {
    if (days === current || busy) return;
    if (days > current) return void save(days);
    appAlert(`Keep scan records for ${label(days)}?`, "Older records are deleted at the next clean-up. Daily counts are kept.", [
      { text: "Cancel", style: "cancel" },
      { text: "Shorten", style: "destructive", onPress: () => void save(days) },
    ]);
  }

  return (
    <View style={styles.stack}>
      <Text style={styles.h2}>How long each scan is kept</Text>
      <Text style={styles.muted}>After this, the individual record is deleted and only daily counts remain. No GPS position or IP address is ever stored.</Text>
      <View style={styles.row}>
        {data.options.map((d) => <Chip key={d} on={current === d} label={label(d)} onPress={() => choose(d)} />)}
      </View>
      <Text style={styles.muted}>
        {data.rawEvents.toLocaleString()} scans held{data.oldestEvent ? `, the oldest from ${logTime(data.oldestEvent)}` : ""}.
        {data.geoAvailable ? "" : " No location database is set up, so country and city stay empty."}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.sm },
    row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 36, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    chipTextOn: { color: colors.white },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: typography.body, color: colors.foreground, backgroundColor: colors.card },
    card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.card, padding: spacing.md, gap: spacing.xs },
    tab: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 40, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    tabOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    segment: { flexDirection: "row", gap: spacing.xs, padding: spacing.xs, borderRadius: radius.md, backgroundColor: colors.muted },
    segmentItem: { flex: 1, minHeight: 36, alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
    segmentItemOn: { backgroundColor: colors.card },
    segmentTextOn: { color: colors.primary },
    blank: { alignItems: "center", gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.card },
    blankIcon: { width: 52, height: 52, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
    centred: { textAlign: "center" },
    hero: { fontSize: 40, fontWeight: "800", color: colors.foreground },
    panelTitle: { fontSize: typography.body, fontWeight: "800", color: colors.foreground, marginBottom: spacing.xs },
    cardTitle: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    h2: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground, marginTop: spacing.sm },
    body: { fontSize: typography.body, color: colors.foreground },
    bold: { fontWeight: "800" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    error: { fontSize: typography.small, fontWeight: "700", color: colors.destructive },
    kpis: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    kpi: { flexGrow: 1, flexBasis: "45%", gap: spacing.xs, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.card, padding: spacing.md },
    kpiHead: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.xs },
    kpiLabel: { flex: 1, fontSize: typography.tiny, fontWeight: "700", color: colors.mutedForeground },
    kpiIcon: { width: 30, height: 30, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
    kpiValue: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
    listRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
    bars: { flexDirection: "row", alignItems: "flex-end", gap: 1, height: 80 },
    barCol: { flex: 1, backgroundColor: colors.primary, borderRadius: 1 },
    axis: { flexDirection: "row", justifyContent: "space-between" },
    heatRow: { flexDirection: "row", alignItems: "center", gap: 1, marginBottom: 1 },
    heatDay: { width: 30, fontSize: typography.tiny, color: colors.mutedForeground },
    heatCell: { flex: 1, height: 14, borderRadius: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  }),
);
