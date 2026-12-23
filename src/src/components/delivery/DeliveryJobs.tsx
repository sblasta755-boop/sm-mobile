import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { ChoiceField, useLabelAccess } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import { DeliveryDetailSheet } from "@/components/delivery/DeliveryDetailSheet";
import { DeliverySettingsPanel } from "@/components/delivery/DeliverySettings";
import { NewDeliverySheet } from "@/components/delivery/NewDeliverySheet";
import { EmptyState, FilterChip, StatusPill, statusColor } from "@/components/delivery/parts";
import { ProofSheet } from "@/components/delivery/ProofSheet";
import { DeliveryRiders, EarningsCard } from "@/components/delivery/DeliveryRiders";
import { TodayLine } from "@/components/delivery/TodayLine";
import { OutBanner } from "@/components/delivery/OutBanner";
import { AvailabilitySwitch, DeliveryOffers } from "@/components/delivery/DeliveryOffers";
import { MyTrip, RunSuggestions } from "@/components/delivery/DeliveryRuns";
import { PoolTab } from "@/components/delivery/PoolTab";
import { DeliveryPayments } from "@/components/delivery/DeliveryPayments";
import { DeliveryMapTab } from "@/components/delivery/DeliveryMapTab";
import { LocationSharing } from "@/components/delivery/LocationSharing";
import { DeliveryFeedback } from "@/components/delivery/DeliveryFeedback";
import { DeliveryOrders } from "@/components/delivery/DeliveryOrders";
import { getDeliveryMe, getPickupCheck, listDeliveries, setDeliveryRiding, setDeliveryStatus } from "@/api/client";
import { pickupWarnings, riderNext, since, type Delivery, type DeliveryMe, type DeliveryStatus, stopText } from "@/domain/delivery";
import { formatMoney } from "@/domain/payment";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");
const REFRESH_MS = 20000;

type View_ = "jobs" | "orders" | "riders" | "pool" | "payments" | "map" | "feedback" | "history" | "settings";
const TABS = [
  { key: "jobs", icon: "bicycle-outline" },
  { key: "orders", icon: "receipt-outline" },
  { key: "riders", icon: "people-outline" },
  { key: "pool", icon: "bicycle" },
  { key: "payments", icon: "cash-outline" },
  { key: "map", icon: "map-outline" },
  { key: "feedback", icon: "chatbubble-outline" },
  { key: "history", icon: "time-outline" },
  { key: "settings", icon: "settings-outline" },
] as const;

type Filter = "open" | "new" | "assigned" | "picked_up" | "arrived";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "open", label: "All" },
  { key: "new", label: "Needs a rider" },
  { key: "assigned", label: "Assigned" },
  { key: "picked_up", label: "On the way" },
  { key: "arrived", label: "At the door" },
];
const HISTORY: DeliveryStatus[] = ["delivered", "failed", "cancelled"];

/** Deliveries: the dispatch board for managers and supervisors, the job list for riders, history and settings.
 * The rider's tab and every other role's Deliveries screen. */
export function DeliveryJobs({ backTo }: { backTo?: string }) {
  useThemeVersion();
  const { token, sites } = useLabelAccess();
  const [me, setMe] = useState<DeliveryMe | null>(null);
  const [rows, setRows] = useState<Delivery[] | null>(null);
  const [view, setView] = useState<View_>("jobs");
  const [chosenSite, setChosenSite] = useState<string>("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("open");
  const [creating, setCreating] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const [handing, setHanding] = useState<Delivery | null>(null);
  const [failing, setFailing] = useState<Delivery | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [togglingRide, setTogglingRide] = useState(false);
  const [waitingOrders, setWaitingOrders] = useState(0);

  useEffect(() => {
    if (!token) return;
    getDeliveryMe(token).then(setMe).catch((e) => fail("Could not load deliveries", e));
  }, [token]);

  const jobsView = view === "jobs" || view === "history";
  const riderOnly = !!me && !me.canDispatch;
  const siteId = sites.some((s) => s.id === chosenSite) ? chosenSite : "";

  const load = useCallback(() => {
    if (!token || !me || view === "settings" || view === "orders" || view === "riders" || view === "pool" || view === "payments" || view === "map" || view === "feedback") return;
    listDeliveries(token, { mine: riderOnly, q: search, siteId: siteId || null })
      .then((r) => setRows(r.deliveries))
      .catch((e) => {
        setRows([]);
        fail("Could not load deliveries", e);
      });
  }, [token, me, riderOnly, search, siteId, view]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  // Refreshes by itself, like the table orders, so a new job shows up without a pull.
  useEffect(() => {
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const mode = view === "history" ? "history" : "open";
  const all = useMemo(
    () => (rows ?? []).filter((d) => (mode === "history" ? HISTORY.includes(d.status) : !HISTORY.includes(d.status))),
    [rows, mode],
  );
  const shown = mode === "open" && filter !== "open" ? all.filter((d) => d.status === filter) : all;
  const count = (status: DeliveryStatus) => all.filter((d) => d.status === status).length;

  // One press at a time per delivery: the buttons lock until the server answers.
  const run = async (id: string, action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(id);
    try {
      await action();
      load();
    } catch (e) {
      fail("Could not update the delivery", e);
    } finally {
      setBusy(null);
    }
  };

  // Only a warning before "Picked up": the kitchen may not be done, or an owner who cooks may be leaving orders waiting.
  const ask = (title: string, message: string, yes: string) =>
    new Promise<boolean>((resolve) =>
      appAlert(title, message, [
        { text: "Not yet", style: "cancel", onPress: () => resolve(false) },
        { text: yes, onPress: () => resolve(true) },
      ]),
    );
  const pickUp = (d: Delivery) =>
    void run(d.id, async () => {
      const warnings = await getPickupCheck(token as string, d.id).then(pickupWarnings).catch(() => [] as string[]);
      if (warnings.length > 0 && !(await ask("Pick up anyway?", warnings.join(" "), "Pick up"))) return;
      await setDeliveryStatus(token as string, d.id, { status: "picked_up" });
    });

  const toggleRiding = async (on: boolean) => {
    if (!token || togglingRide) return;
    setTogglingRide(true);
    try {
      const r = await setDeliveryRiding(token, on);
      setMe((m) => (m ? { ...m, ridingNow: r.ridingNow } : m));
    } catch (e) {
      fail("Could not change this", e);
    } finally {
      setTogglingRide(false);
    }
  };

  if (!me || !token) {
    return (
      <Screen title="Deliveries" backTo={backTo}>
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  const tabs = TABS.filter((t) => (t.key !== "settings" || me.canManage) && (t.key !== "orders" || me.canDispatch) && (t.key !== "riders" || me.canManage) && (t.key !== "feedback" || me.canDispatch) && (t.key !== "map" || me.canDispatch) && (t.key !== "payments" || me.canManage) && (t.key !== "pool" || me.isRider)).map((t) => ({
    ...t,
    label:
      t.key === "jobs" ? (me.canDispatch ? "Board" : "My jobs") : t.key === "orders" ? (waitingOrders ? `Orders (${waitingOrders})` : "Orders") : t.key === "riders" ? "Riders" : t.key === "feedback" ? "Feedback" : t.key === "map" ? "Map" : t.key === "payments" ? "Payments" : t.key === "pool" ? "Pool" : t.key === "history" ? "History" : "Settings",
  }));

  const decline = (d: Delivery) =>
    appAlert("Decline this delivery?", "It goes back to the dispatcher.", [
      { text: "Keep it", style: "cancel" },
      { text: "Decline", style: "destructive", onPress: () => void run(d.id, () => setDeliveryStatus(token, d.id, { status: "new" })) },
    ]);

  return (
    <Screen title="Deliveries" backTo={backTo}>
      <View style={styles.stack}>
        <View style={styles.tabs}>
          {tabs.map((t) => {
            const on = view === t.key;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  if (t.key === view) return;
                  setRows(null);
                  setView(t.key);
                }}
                style={[styles.tab, on && styles.tabOn]}
              >
                <Ionicons name={t.icon} size={18} color={on ? colors.primary : colors.mutedForeground} />
                <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {view === "settings" ? <DeliverySettingsPanel token={token} me={me} sites={sites} onConfig={(config) => setMe({ ...me, config })} /> : null}

        {view === "riders" ? <DeliveryRiders token={token} sites={siteId ? sites.filter((s) => s.id === siteId) : sites} /> : null}

        {view === "pool" ? <PoolTab /> : null}

        {view === "payments" ? <DeliveryPayments /> : null}

        {view === "map" ? <DeliveryMapTab token={token} siteId={siteId || null} /> : null}

        {view === "feedback" ? <DeliveryFeedback token={token} siteId={siteId || null} /> : null}

        {view === "orders" ? <DeliveryOrders token={token} siteId={siteId || null} onWaiting={setWaitingOrders} /> : null}

        {view !== "settings" ? <TodayLine token={token} sites={siteId ? sites.filter((s) => s.id === siteId) : sites} /> : null}
        {view !== "settings" ? <OutBanner token={token} sites={siteId ? sites.filter((s) => s.id === siteId) : sites} /> : null}

        {view === "jobs" && me.isRider && !(me.canRide && me.canDispatch) ? (
          <AvailabilitySwitch token={token} me={me} onChange={(available) => setMe({ ...me, available })} />
        ) : null}

        {view === "jobs" && me.isRider ? <LocationSharing token={token} me={me} onMe={(patch) => setMe({ ...me, ...patch })} /> : null}

        {view === "jobs" && me.isRider ? <DeliveryOffers token={token} onTaken={load} /> : null}

        {view === "jobs" && me.isRider ? <MyTrip token={token} onChanged={load} /> : null}

        {view === "jobs" && me.canDispatch ? <RunSuggestions token={token} siteId={siteId || null} onMade={load} /> : null}

        {view === "jobs" && me.isRider && !me.canDispatch ? <EarningsCard token={token} /> : null}

        {jobsView && me.canRide && me.canDispatch ? (
          <View style={styles.ridingRow}>
            <View style={styles.grow}>
              <Text style={styles.ridingTitle}>I am delivering now</Text>
              <Text style={styles.ridingSub}>Orders at a self-delivery site come to you while this is on.</Text>
            </View>
            {togglingRide ? <ActivityIndicator color={colors.primary} /> : <Switch value={me.ridingNow} onValueChange={(on) => void toggleRiding(on)} />}
          </View>
        ) : null}

        {view !== "settings" && sites.length > 1 && me.canDispatch ? (
          <ChoiceField
            label="Site"
            value={siteId}
            choices={[{ value: "", label: "All sites" }, ...sites.map((s) => ({ value: s.id, label: s.name }))]}
            onChange={setChosenSite}
          />
        ) : null}

        {view === "jobs" ? (
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>{riderOnly ? "Your deliveries" : "On the road"}</Text>
            <Text style={styles.heroValue}>{rows === null ? "-" : all.length}</Text>
            {!riderOnly && rows !== null ? (
              <Text style={styles.heroDetail}>
                {count("new")} waiting for a rider, {count("picked_up") + count("arrived")} on the way
              </Text>
            ) : null}
            {me.canDispatch ? (
              <Pressable accessibilityRole="button" onPress={() => setCreating(true)} style={styles.newJob}>
                <Ionicons name="add" size={20} color={colors.primary} />
                <Text style={styles.newJobText}>New delivery</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {jobsView ? (
          <View style={styles.searchBox}>
            <Ionicons name="search" size={17} color={colors.mutedForeground} />
            <TextInput
              style={styles.search}
              accessibilityLabel="Search deliveries"
              placeholder="Search order, customer, address or rider"
              placeholderTextColor={colors.mutedForeground}
              maxLength={60}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        ) : null}

        {view === "jobs" && me.canDispatch && all.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {FILTERS.map((f) => (
              <FilterChip key={f.key} label={f.label} count={f.key === "open" ? all.length : count(f.key)} on={filter === f.key} onPress={() => setFilter(f.key)} />
            ))}
          </ScrollView>
        ) : null}

        {jobsView && rows === null ? <ActivityIndicator color={colors.primary} /> : null}
        {jobsView && rows !== null && shown.length === 0 ? (
          search ? (
            <EmptyState title="Nothing found" text="No delivery matches your search." />
          ) : view === "jobs" ? (
            <EmptyState
              title={riderOnly ? "No deliveries for you" : "Nothing on the road"}
              text={riderOnly ? "When a dispatcher gives you a delivery it shows here, and you are told." : "Add a delivery and give it to a rider."}
            />
          ) : (
            <EmptyState title="No history yet" text="Deliveries appear here once they are delivered, not delivered or cancelled." />
          )
        ) : null}

        {jobsView
          ? shown.map((d) => {
              const next = riderNext(d.status);
              const locked = busy === d.id;
              return (
                <View key={d.id} style={styles.card}>
                  <View style={[styles.rail, { backgroundColor: statusColor(d.status) }]} />
                  <Pressable accessibilityRole="button" accessibilityLabel={`Open delivery ${d.reference || d.dropoff.address}`} onPress={() => setOpened(d.id)} style={styles.head}>
                    <View style={styles.headMain}>
                      <Text style={styles.title} numberOfLines={1}>
                        {d.dropoff.name || d.dropoff.address}
                      </Text>
                      <Text style={styles.sub} numberOfLines={1}>
                        {d.dropoff.name ? d.dropoff.address : d.itemsSummary}
                      </Text>
                      <Text style={styles.sub} numberOfLines={1}>
                        {[d.reference, d.riderName && `Rider ${d.riderName}`, d.run && stopText(d.run.position, d.run.of), d.offerNote, since(d.createdAt)].filter(Boolean).join(" · ")}
                      </Text>
                      {d.cashDueCents > 0 && d.status !== "delivered" ? <Text style={styles.cash}>Cash to collect {formatMoney(d.cashDueCents)}</Text> : null}
                    </View>
                    <StatusPill status={d.status} />
                  </Pressable>
                  {mode === "open" && me.isRider && d.riderId && next ? (
                    <View style={styles.actions}>
                      <Button style={styles.grow} fullWidth={false} loading={locked} disabled={locked} onPress={() => (next.to === "delivered" ? setHanding(d) : next.to === "picked_up" ? pickUp(d) : void run(d.id, () => setDeliveryStatus(token, d.id, { status: next.to })))}>
                        {next.label}
                      </Button>
                      {d.status === "assigned" ? (
                        <Button variant="outline" fullWidth={false} disabled={locked} onPress={() => decline(d)}>
                          Decline
                        </Button>
                      ) : (
                        <Button variant="outline" fullWidth={false} disabled={locked} onPress={() => { setReason(""); setFailing(d); }}>
                          Could not deliver
                        </Button>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })
          : null}
      </View>

      {creating ? (
        <NewDeliverySheet
          token={token}
          config={me.config}
          sites={sites}
          siteId={siteId || null}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            load();
          }}
        />
      ) : null}
      {opened ? <DeliveryDetailSheet token={token} id={opened} me={me} onClose={() => setOpened(null)} onChanged={load} /> : null}
      {handing ? (
        <ProofSheet
          token={token}
          delivery={handing}
          config={me.config}
          onClose={() => setHanding(null)}
          onDone={() => {
            setHanding(null);
            load();
          }}
        />
      ) : null}
      {failing ? (
        <Sheet title="Could not deliver?" onClose={() => setFailing(null)}>
          <Text style={styles.sub}>Say what happened. The dispatcher decides what is next.</Text>
          <InputField label="Reason" value={reason} onChange={setReason} maxLength={200} placeholder="Nobody home, wrong address, refused" />
          <Button
            variant="destructive"
            disabled={!reason.trim()}
            onPress={() => {
              const d = failing;
              const why = reason.trim();
              setFailing(null);
              void run(d.id, () => setDeliveryStatus(token, d.id, { status: "failed", reason: why }));
            }}
          >
            Mark not delivered
          </Button>
        </Sheet>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    ridingRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    ridingTitle: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    ridingSub: { fontSize: typography.small, color: colors.mutedForeground },
    tabs: { flexDirection: "row", gap: 4, padding: 4, borderRadius: radius.xl, backgroundColor: colors.muted },
    tab: { flex: 1, alignItems: "center", gap: 2, paddingVertical: spacing.sm, borderRadius: radius.lg },
    tabOn: { backgroundColor: colors.card },
    tabText: { fontSize: typography.tiny, fontWeight: "700", color: colors.mutedForeground },
    tabTextOn: { color: colors.foreground },
    hero: { gap: 2, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.primary },
    heroLabel: { fontSize: typography.tiny, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: colors.primaryForeground, opacity: 0.85 },
    heroValue: { fontSize: 40, fontWeight: "800", color: colors.primaryForeground },
    heroDetail: { fontSize: typography.small, color: colors.primaryForeground },
    newJob: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs, minHeight: 48, marginTop: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.card },
    newJobText: { fontSize: typography.body, fontWeight: "800", color: colors.primary },
    searchBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.round, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    search: { flex: 1, paddingVertical: spacing.md, color: colors.foreground, fontSize: typography.body },
    filters: { gap: spacing.sm },
    card: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" },
    rail: { position: "absolute", left: 0, top: 0, bottom: 0, width: 5 },
    head: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
    headMain: { flex: 1, gap: 2 },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    cash: { fontSize: typography.small, fontWeight: "700", color: colors.foreground },
    actions: { flexDirection: "row", gap: spacing.sm },
  }),
);
