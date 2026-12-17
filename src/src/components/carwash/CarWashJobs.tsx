import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { ChoiceField, useLabelAccess } from "@/components/labels/common";
import { JobDetailSheet } from "@/components/carwash/JobDetailSheet";
import { CarWashSettingsPanel } from "@/components/carwash/CarWashSettings";
import { NewJobSheet } from "@/components/carwash/NewJobSheet";
import { PaySheet } from "@/components/carwash/PaySheet";
import { EmptyState, FilterChip, Hero, Plate, Stars, StatusPill, StepTrack, payLabel, statusColor } from "@/components/carwash/parts";
import {
  decideCarWashExtra,
  getCarWashMe,
  listCarWashDriveOffs,
  listCarWashJobs,
  payCarWashJob,
  setCarWashJobStatus,
} from "@/api/client";
import { dayLabel, nextStatus, since, type CarWashJob, type CarWashMe } from "@/domain/carWash";
import { isFieldRole } from "@/features/roles";
import { formatMoney } from "@/domain/payment";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

type View_ = "jobs" | "history" | "driveoffs" | "settings";
const TABS = [
  { key: "jobs", label: "Jobs", icon: "car-outline" },
  { key: "history", label: "History", icon: "time-outline" },
  { key: "driveoffs", label: "Drive-offs", icon: "warning-outline" },
  { key: "settings", label: "Settings", icon: "settings-outline" },
] as const;

type Filter = "all" | "queued" | "washing" | "done";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "queued", label: "Waiting" },
  { key: "washing", label: "Washing" },
  { key: "done", label: "Ready" },
];

/** Jobs and drive-offs for the car wash: the field staff's tab and every other role's Car wash screen. */
export function CarWashJobs({ backTo }: { backTo?: string }) {
  useThemeVersion();
  const { token, sites } = useLabelAccess();
  const { currentUser } = useSmartClean();
  const isSupervisor = !isFieldRole(currentUser?.role);
  const [chosenSite, setChosenSite] = useState<string | null>(null);
  const siteId = sites.some((s) => s.id === chosenSite) ? chosenSite : (sites[0]?.id ?? null);
  const [me, setMe] = useState<CarWashMe | null>(null);
  const [jobs, setJobs] = useState<CarWashJob[] | null>(null);
  const [view, setView] = useState<View_>("jobs");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const [paying, setPaying] = useState<CarWashJob | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!token) return;
    getCarWashMe(token).then(setMe).catch((e) => fail("Could not load the car wash", e));
  }, [token]);

  const load = useCallback(() => {
    if (!token || view === "settings") return;
    const request =
      view === "driveoffs" ? listCarWashDriveOffs(token, siteId) : listCarWashJobs(token, siteId, search, view === "history" ? "history" : "active");
    request.then(setJobs).catch((e) => {
      setJobs([]);
      fail("Could not load jobs", e);
    });
  }, [token, siteId, search, view]);
  const show = (next: View_) => {
    if (next === view) return;
    setJobs(null);
    setView(next);
  };
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  // One press at a time per job: the buttons lock until the server answers.
  const run = async (jobId: string, action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(jobId);
    try {
      await action();
      load();
    } catch (e) {
      fail("Could not update the job", e);
    } finally {
      setBusy(null);
    }
  };

  if (!me) {
    return (
      <Screen title="Car wash" backTo={backTo}>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  const all = view === "settings" ? [] : (jobs ?? []);
  const count = (status: string) => all.filter((j) => j.status === status).length;
  const unpaid = all.filter((j) => j.status === "done" && !j.paid).length;
  const takings = all.filter((j) => j.paid).reduce((n, j) => n + j.totalCents, 0);
  const rated = all.filter((j) => j.rating !== null);
  const average = rated.length ? rated.reduce((n, j) => n + (j.rating ?? 0), 0) / rated.length : null;
  const shown = view === "jobs" && filter !== "all" ? all.filter((j) => j.status === filter) : all;
  // History reads as a diary: visits sit under the day the car came in.
  const days: { label: string; jobs: CarWashJob[] }[] = [];
  if (view === "history") {
    for (const job of all) {
      const label = dayLabel(job.createdAt);
      const day = days.find((d) => d.label === label);
      if (day) day.jobs.push(job);
      else days.push({ label, jobs: [job] });
    }
  }
  const loading = view !== "settings" && jobs === null;

  return (
    <Screen title="Car wash" backTo={backTo}>
      <View style={styles.stack}>
        <View style={styles.tabs}>
          {TABS.filter((t) => t.key !== "settings" || me.canManage).map((t) => {
            const on = view === t.key;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => show(t.key)}
                style={[styles.tab, on && styles.tabOn]}
              >
                <Ionicons name={t.icon} size={18} color={on ? colors.primary : colors.mutedForeground} />
                <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {sites.length > 1 && view !== "settings" ? (
          <ChoiceField
            label="Site"
            value={siteId ?? ""}
            choices={sites.map((s) => ({ value: s.id, label: s.name }))}
            onChange={setChosenSite}
          />
        ) : null}
        {view === "settings" ? <CarWashSettingsPanel /> : null}

        {view === "jobs" && jobs ? (
          <Hero label="In the wash now" value={`${all.length} ${all.length === 1 ? "car" : "cars"}`}>
            <View style={styles.heroLine}>
              <Text style={styles.heroDetail}>{formatMoney(takings)} paid</Text>
              {unpaid > 0 ? (
                <View style={styles.owing}>
                  <Text style={styles.owingText}>{unpaid} ready, not paid</Text>
                </View>
              ) : null}
            </View>
            {me.canOperate ? (
              <Pressable
                accessibilityRole="button"
                disabled={!siteId}
                onPress={() => setCreating(true)}
                style={styles.newJob}
              >
                <Ionicons name="add" size={20} color={colors.primary} />
                <Text style={styles.newJobText}>New job</Text>
              </Pressable>
            ) : null}
          </Hero>
        ) : null}
        {view === "history" && jobs ? (
          <Hero label="Taken" value={formatMoney(takings)}>
            <View style={styles.figures}>
              {[
                ["Handed over", String(count("collected"))],
                ["Cancelled", String(count("cancelled"))],
                ["Rating", average === null ? "None" : average.toFixed(1)],
              ].map(([label, value]) => (
                <View key={label} style={styles.figure}>
                  <Text style={styles.figureLabel}>{label}</Text>
                  <Text style={styles.figureValue}>{value}</Text>
                </View>
              ))}
            </View>
          </Hero>
        ) : null}

        {view === "jobs" || view === "history" ? (
          <View style={styles.searchBox}>
            <Ionicons name="search" size={17} color={colors.mutedForeground} />
            <TextInput
              style={styles.search}
              accessibilityLabel="Search by number plate"
              placeholder="Search plate"
              placeholderTextColor={colors.mutedForeground}
              maxLength={20}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        ) : null}
        {view === "jobs" && all.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {FILTERS.map((f) => (
              <FilterChip
                key={f.key}
                label={f.label}
                count={f.key === "all" ? all.length : count(f.key)}
                on={filter === f.key}
                onPress={() => setFilter(f.key)}
              />
            ))}
          </ScrollView>
        ) : null}

        {loading ? <ActivityIndicator color={colors.primary} /> : null}
        {view !== "settings" && jobs?.length === 0 ? (
          search && view !== "driveoffs" ? (
            <EmptyState title="No car found" text="No plate here matches your search." />
          ) : view === "jobs" ? (
            <EmptyState title="The bays are clear" text="Add a job when a car pulls in and it shows here until it is handed over." />
          ) : view === "history" ? (
            <EmptyState title="No visits yet" text="Cars appear here once they are handed over." />
          ) : (
            <EmptyState title="All paid up" text="Finished cars that stay unpaid past the drive-off window show here." />
          )
        ) : null}
        {view === "jobs" && all.length > 0 && shown.length === 0 ? <Text style={styles.muted}>No cars at this stage.</Text> : null}

        {view === "history"
          ? days.map((day) => (
              <View key={day.label} style={styles.day}>
                <Text style={styles.dayLabel}>{day.label}</Text>
                <View style={styles.list}>
                  {day.jobs.map((job, i) => (
                    <Pressable
                      key={job.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${job.plate || "this job"}`}
                      onPress={() => setOpened(job.id)}
                      style={[styles.visit, i > 0 && styles.visitRule]}
                    >
                      <View style={styles.visitMain}>
                        <Plate plate={job.plate} small />
                        <Text style={styles.sub} numberOfLines={1}>
                          {job.packageName}
                        </Text>
                        {job.rating !== null ? <Stars value={job.rating} /> : null}
                      </View>
                      <View style={styles.right}>
                        <Text style={[styles.price, job.status === "cancelled" && styles.struck]}>{formatMoney(job.totalCents)}</Text>
                        <Text style={styles.sub}>{job.status === "cancelled" ? "Cancelled" : job.paid ? payLabel(job.paidMethod) : "Not paid"}</Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))
          : null}

        {view === "driveoffs" && all.length > 0 ? (
          <View style={styles.owed}>
            <Text style={styles.owedLabel}>Still owed</Text>
            <Text style={styles.owedValue}>{formatMoney(all.reduce((n, j) => n + j.totalCents, 0))}</Text>
            <Text style={styles.sub}>
              {all.length} finished {all.length === 1 ? "car" : "cars"} not paid for
            </Text>
          </View>
        ) : null}
        {view === "driveoffs"
          ? all.map((job) => (
              <View key={job.id} style={styles.card}>
                <View style={styles.head}>
                  <View style={styles.headMain}>
                    <Plate plate={job.plate} />
                    <Text style={styles.sub} numberOfLines={1}>
                      {[job.packageName, job.vehicleNote].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                  <View style={styles.right}>
                    <Text style={[styles.amount, styles.dangerText]}>{formatMoney(job.totalCents)}</Text>
                    {job.doneAt ? <Text style={styles.sub}>done {since(job.doneAt)} ago</Text> : null}
                  </View>
                </View>
                {me.canOperate ? (
                  <Button loading={busy === job.id} onPress={() => setPaying(job)}>
                    Take payment
                  </Button>
                ) : null}
              </View>
            ))
          : null}

        {view === "jobs"
          ? shown.map((job) => {
              const next = nextStatus(job);
              const locked = busy === job.id;
              // The person washing it or a supervisor moves it on; anyone who runs the wash can take payment.
              const mine = isSupervisor || job.assigneeId === currentUser?.id;
              const canPay = !job.paid && job.status !== "queued";
              return (
                <View key={job.id} style={[styles.card, job.driveOffRisk && styles.cardRisk]}>
                  <View style={[styles.rail, { backgroundColor: statusColor(job.status) }]} />
                  <View style={styles.head}>
                    <View style={styles.headMain}>
                      <Plate plate={job.plate} />
                      <Text style={styles.sub} numberOfLines={1}>
                        {[job.vehicleNote, job.bayName].filter(Boolean).join(" · ") || "No bay"}
                      </Text>
                    </View>
                    <View style={styles.right}>
                      <StatusPill status={job.status} />
                      <Text style={styles.sub}>{since(job.createdAt)} ago</Text>
                    </View>
                  </View>
                  <View style={styles.head}>
                    <View style={styles.headMain}>
                      <Text style={styles.title} numberOfLines={1}>
                        {job.packageName}
                      </Text>
                      {job.addons.length ? (
                        <Text style={styles.sub} numberOfLines={1}>
                          + {job.addons.map((a) => a.name).join(", ")}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.right}>
                      <Text style={styles.amount}>{formatMoney(job.totalCents)}</Text>
                      <Text style={[styles.sub, job.paid && styles.paid]}>
                        {job.paid ? `Paid by ${job.paidMethod === "eft" ? "EFT" : job.paidMethod}` : "Not paid"}
                      </Text>
                    </View>
                  </View>
                  {job.status !== "cancelled" ? <StepTrack status={job.status} /> : null}
                  {job.driveOffRisk ? (
                    <View style={styles.risk}>
                      <Ionicons name="alert-circle-outline" size={16} color={colors.destructive} />
                      <Text style={styles.dangerText}>Done and still unpaid</Text>
                    </View>
                  ) : null}
                  {me.canOperate && job.extraRequests.length > 0 ? (
                    <View style={styles.asked}>
                      <Text style={styles.title}>The customer asked for</Text>
                      {job.extraRequests.map((r) => (
                        <View key={r.id} style={styles.askedRow}>
                          <Text style={[styles.sub, styles.grow]}>
                            {r.name}, {formatMoney(r.priceCents)}
                          </Text>
                          <Button fullWidth={false} disabled={locked} onPress={() => run(job.id, () => decideCarWashExtra(token!, job.id, r.id, true))}>
                            Add
                          </Button>
                          <Button fullWidth={false} variant="outline" disabled={locked} onPress={() => run(job.id, () => decideCarWashExtra(token!, job.id, r.id, false))}>
                            Decline
                          </Button>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {me.canOperate ? (
                    <View style={styles.actions}>
                      {next && mine ? (
                        <Button style={styles.grow} fullWidth={false} disabled={locked} onPress={() => run(job.id, () => setCarWashJobStatus(token!, job.id, next.status))}>
                          {next.label}
                        </Button>
                      ) : null}
                      {canPay ? (
                        <Button style={styles.grow} fullWidth={false} variant={next && mine ? "outline" : "primary"} disabled={locked} onPress={() => setPaying(job)}>
                          Take payment
                        </Button>
                      ) : null}
                      {job.status === "queued" && me.canManage ? (
                        <Button fullWidth={false} variant="ghost" disabled={locked} onPress={() => run(job.id, () => setCarWashJobStatus(token!, job.id, "cancelled"))}>
                          Cancel job
                        </Button>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })
          : null}
      </View>

      {opened && token ? <JobDetailSheet token={token} jobId={opened} onClose={() => setOpened(null)} /> : null}
      {creating && siteId && token ? (
        <NewJobSheet
          token={token}
          siteId={siteId}
          me={me}
          selfIsField={isFieldRole(currentUser?.role)}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            load();
          }}
        />
      ) : null}
      {paying ? (
        <PaySheet
          methods={me.config.payMethods}
          total={paying.totalCents}
          onClose={() => setPaying(null)}
          onPick={async (method) => {
            const job = paying;
            setPaying(null);
            await run(job.id, () => payCarWashJob(token!, job.id, method));
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    tabs: { flexDirection: "row", gap: 4, padding: 4, borderRadius: radius.xl, backgroundColor: colors.muted },
    tab: { flex: 1, alignItems: "center", gap: 2, paddingVertical: spacing.sm, borderRadius: radius.lg },
    tabOn: { backgroundColor: colors.card },
    tabText: { fontSize: typography.tiny, fontWeight: "700", color: colors.mutedForeground },
    tabTextOn: { color: colors.foreground },
    heroLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
    heroDetail: { fontSize: typography.small, color: colors.primaryForeground },
    owing: { backgroundColor: colors.destructive, borderRadius: radius.round, paddingHorizontal: 10, paddingVertical: 2 },
    owingText: { fontSize: typography.tiny, fontWeight: "700", color: colors.white },
    newJob: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs, minHeight: 48, marginTop: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.card },
    newJobText: { fontSize: typography.body, fontWeight: "800", color: colors.primary },
    figures: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
    figure: { flex: 1, alignItems: "center", padding: spacing.sm, borderRadius: radius.lg, backgroundColor: "rgba(255,255,255,0.16)" },
    figureLabel: { fontSize: typography.tiny, color: colors.primaryForeground, opacity: 0.85 },
    figureValue: { fontSize: typography.body, fontWeight: "800", color: colors.primaryForeground },
    searchBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.round, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    search: { flex: 1, paddingVertical: spacing.md, color: colors.foreground, fontSize: typography.body },
    filters: { gap: spacing.sm },
    day: { gap: spacing.sm },
    dayLabel: { fontSize: typography.tiny, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: colors.mutedForeground },
    list: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" },
    visit: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md },
    visitRule: { borderTopWidth: 1, borderTopColor: colors.border },
    visitMain: { flex: 1, gap: 4 },
    card: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" },
    cardRisk: { borderColor: colors.destructive },
    rail: { position: "absolute", left: 0, top: 0, bottom: 0, width: 5 },
    head: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
    headMain: { flex: 1, gap: 4 },
    right: { alignItems: "flex-end", gap: 3 },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    price: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    amount: { fontSize: typography.body + 3, fontWeight: "800", color: colors.foreground },
    struck: { color: colors.mutedForeground, textDecorationLine: "line-through" },
    paid: { color: colors.success },
    owed: { gap: 2, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.destructive, backgroundColor: colors.destructiveSoft },
    owedLabel: { fontSize: typography.tiny, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: colors.destructive },
    owedValue: { fontSize: 34, fontWeight: "800", color: colors.foreground },
    risk: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.destructiveSoft },
    dangerText: { color: colors.destructive, fontWeight: "700" },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    muted: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center" },
    asked: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: "rgba(245,158,11,0.12)" },
    askedRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  }),
);
