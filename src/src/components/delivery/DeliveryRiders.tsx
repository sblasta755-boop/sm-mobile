import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { ChoiceField } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import { ScanPanel } from "@/components/OnboardKit";
import {
  addTempRider,
  approveStaffOnboarding,
  fetchStaffOnboardingQrSvg,
  getMyEarnings,
  getSettleHistory,
  getSettleSummary,
  getStaffOnboardingStatus,
  listTempRiders,
  rejectStaffOnboarding,
  revealStaffOnboardingCode,
  setTempAccess,
  settleRider,
  type StaffGrant,
} from "@/api/client";
import { EmptyState } from "@/components/delivery/parts";
import {
  DURATION_LABEL,
  MAX_ACCESS_DAYS,
  accessText,
  differenceText,
  handedInCents,
  randsText,
  type AccessDuration,
  type Earnings,
  type Settlement,
  type SettleRow,
  type TempRider,
  riderRatingText,
} from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).slice(0, 60);

function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  useThemeVersion();
  return (
    <View style={styles.searchBox}>
      <Ionicons name="search" size={17} color={colors.mutedForeground} />
      <TextInput
        style={styles.search}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={colors.mutedForeground}
        maxLength={60}
        value={value}
        onChangeText={onChange}
      />
    </View>
  );
}

/** The Riders tab: temporary riders (add, extend, end), and settling up with each rider. */
export function DeliveryRiders({ token, sites }: { token: string; sites: { id: string; name: string }[] }) {
  useThemeVersion();
  const [temp, setTemp] = useState<TempRider[] | null>(null);
  const [settle, setSettle] = useState<SettleRow[] | null>(null);
  const [history, setHistory] = useState<Settlement[] | null>(null);
  const [tq, setTq] = useState("");
  const [sq, setSq] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [settling, setSettling] = useState<SettleRow | null>(null);
  const [extending, setExtending] = useState<TempRider | null>(null);

  const loadTemp = useCallback(() => {
    listTempRiders(token, tq.trim())
      .then(setTemp)
      .catch((e) => {
        setTemp([]);
        fail("Could not load riders", e);
      });
  }, [token, tq]);
  const loadSettle = useCallback(() => {
    getSettleSummary(token, sq.trim()).then(setSettle).catch(() => setSettle([]));
    getSettleHistory(token, sq.trim()).then(setHistory).catch(() => setHistory([]));
  }, [token, sq]);
  useEffect(() => {
    const t = setTimeout(loadTemp, 250);
    return () => clearTimeout(t);
  }, [loadTemp]);
  useEffect(() => {
    const t = setTimeout(loadSettle, 250);
    return () => clearTimeout(t);
  }, [loadSettle]);

  const run = async (id: string, fn: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(id);
    try {
      await fn();
      loadTemp();
      loadSettle();
      return true;
    } catch (e) {
      fail("Could not update", e);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const end = (r: TempRider) =>
    appAlert(`End access for ${r.name}?`, "They are signed out now, and any job they have not started goes back to the list.", [
      { text: "Keep it", style: "cancel" },
      { text: "End access", style: "destructive", onPress: () => void run(r.id, () => setTempAccess(token, r.id, "revoke")) },
    ]);

  return (
    <View style={styles.stack}>
      <View style={styles.row}>
        <Text style={styles.heading}>Temporary riders</Text>
        <Button fullWidth={false} onPress={() => setAdding(true)}>
          Add one
        </Button>
      </View>
      <SearchBox value={tq} onChange={setTq} label="Search temporary riders" />
      {temp === null ? (
        <ActivityIndicator color={colors.primary} />
      ) : temp.length === 0 ? (
        <EmptyState title="No temporary riders" text="Add a helper or freelancer for a day or a week. Their access ends by itself." />
      ) : (
        temp.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.row}>
              <View style={styles.grow}>
                <Text style={styles.title}>{r.name}</Text>
                <Text style={styles.sub}>{r.email}</Text>
              </View>
              <Text style={styles.pill}>{r.status === "Pending Activation" ? "Not signed in yet" : accessText(r.state, r.accessUntil)}</Text>
            </View>
            <Text style={styles.line}>
              {r.trips} trips waiting to be settled, owed {randsText(r.owedCents)}
            </Text>
            <View style={styles.row}>
              <Button variant="outline" fullWidth={false} style={styles.grow} disabled={busy === r.id} onPress={() => setExtending(r)}>
                Extend
              </Button>
              {r.state !== "ended" ? (
                <Button variant="outline" fullWidth={false} style={styles.grow} loading={busy === r.id} disabled={busy === r.id} onPress={() => end(r)}>
                  End access
                </Button>
              ) : null}
            </View>
          </View>
        ))
      )}

      <Text style={styles.heading}>Settle up</Text>
      <SearchBox value={sq} onChange={setSq} label="Search riders to settle" />
      {settle === null ? (
        <ActivityIndicator color={colors.primary} />
      ) : settle.length === 0 ? (
        <EmptyState title="Nothing to settle" text="Delivered trips that have not been settled show up here." />
      ) : (
        settle.map((row) => (
          <View key={row.riderId} style={styles.card}>
            <Text style={styles.title}>
              {row.riderName}
              {row.temporary ? " (temporary)" : ""}
            </Text>
            <Text style={styles.line}>
              {row.trips} trips. Owed to them: {randsText(row.payCents + row.tipsCents)} ({randsText(row.payCents)} pay, {randsText(row.tipsCents)} tips). Cash they should hand in:{" "}
              {randsText(row.cashExpectedCents)}.
            </Text>
            <Button loading={busy === row.riderId} disabled={busy === row.riderId} onPress={() => setSettling(row)}>
              Record settlement
            </Button>
          </View>
        ))
      )}
      {history && history.length > 0 ? (
        <>
          <Text style={styles.sub}>Past settlements</Text>
          {history.map((h) => (
            <View key={h.id} style={styles.card}>
              <Text style={styles.title}>
                {h.riderName}, {new Date(h.createdAt).toLocaleDateString()}
              </Text>
              <Text style={styles.line}>
                {h.trips} trips, handed in {randsText(h.cashHandedInCents)} of {randsText(h.cashExpectedCents)}.
              </Text>
              <Text style={[styles.line, h.differenceCents < 0 && styles.danger]}>{differenceText(h.differenceCents)}</Text>
              {h.note ? <Text style={styles.sub}>{h.note}</Text> : null}
            </View>
          ))}
        </>
      ) : null}

      {adding ? (
        <TempRiderSheet
          token={token}
          sites={sites}
          onClose={() => setAdding(false)}
          onAdded={() => {
            loadTemp();
            loadSettle();
          }}
        />
      ) : null}
      {extending ? (
        <Sheet title={`Extend access for ${extending.name}`} onClose={() => busy === null && setExtending(null)}>
          {(["today", "24h", "7d"] as const).map((d) => (
            <Button
              key={d}
              variant="outline"
              loading={busy === extending.id}
              disabled={busy !== null}
              onPress={() => void run(extending.id, () => setTempAccess(token, extending.id, d)).then((ok) => ok && setExtending(null))}
            >
              {DURATION_LABEL[d]}
            </Button>
          ))}
        </Sheet>
      ) : null}
      {settling ? (
        <SettleSheet
          row={settling}
          busy={busy === settling.riderId}
          onClose={() => busy === null && setSettling(null)}
          onSave={(cents, note) =>
            run(settling.riderId, () => settleRider(token, { riderId: settling.riderId, handedInCents: cents, note: note || undefined, requestId: newId() })).then(
              (ok) => ok && setSettling(null),
            )
          }
        />
      ) : null}
    </View>
  );
}

function SettleSheet({ row, busy, onClose, onSave }: { row: SettleRow; busy: boolean; onClose: () => void; onSave: (cents: number, note: string) => void }) {
  const [text, setText] = useState((row.cashExpectedCents / 100).toFixed(2));
  const [note, setNote] = useState("");
  const cents = handedInCents(text);
  return (
    <Sheet title={`Settle up with ${row.riderName}`} onClose={onClose}>
      <Text style={styles.line}>
        {row.cashExpectedCents > 0 ? `They collected ${randsText(row.cashExpectedCents)} in cash. How much did they hand in?` : "They have no cash to hand in. Enter 0."}
      </Text>
      <InputField label="Cash handed in (R)" value={text} onChange={setText} keyboard="decimal-pad" maxLength={12} />
      {cents !== null ? <Text style={styles.sub}>{differenceText(cents - row.cashExpectedCents)}</Text> : <Text style={styles.danger}>Enter an amount like 150 or 150.50</Text>}
      <InputField label="Note (optional)" value={note} onChange={setNote} maxLength={300} />
      <Button loading={busy} disabled={busy || cents === null} onPress={() => cents !== null && onSave(cents, note)}>
        Record
      </Button>
    </Sheet>
  );
}

/** Add a helper or freelancer: who, how long, paid per trip, then the QR they scan and the approval. */
function TempRiderSheet({ token, sites, onClose, onAdded }: { token: string; sites: { id: string; name: string }[]; onClose: () => void; onAdded: () => void }) {
  useThemeVersion();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [siteId, setSiteId] = useState(sites.length === 1 ? sites[0].id : "");
  const [duration, setDuration] = useState<AccessDuration>("24h");
  const [date, setDate] = useState("");
  const [payPerTrip, setPayPerTrip] = useState(true);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ staffUserId: string; name: string } | null>(null);

  if (created) return <CodeSheet token={token} staffUserId={created.staffUserId} name={created.name} onClose={() => { onAdded(); onClose(); }} />;

  const until = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T23:59:00`) : null;
  const days = until ? (until.getTime() - Date.now()) / 86_400_000 : 0;
  const whoProblem = name.trim().length < 2 ? "Enter their name" : !EMAIL.test(email.trim()) ? "Enter an email address they can open" : !siteId ? "Choose the site they will deliver for" : null;
  const whenProblem =
    duration === "date" ? (!until || days <= 0 ? "Enter a future date like 2027-01-15" : days > MAX_ACCESS_DAYS ? `Access can last at most ${MAX_ACCESS_DAYS} days. Add them as staff instead.` : null) : null;
  const blocked = [whoProblem, whenProblem, null][step] ?? null;
  const STEPS = ["Who", "How long", "Pay"];

  const save = async () => {
    if (saving || whoProblem || whenProblem) return;
    setSaving(true);
    try {
      const out = await addTempRider(token, {
        displayName: name.trim(),
        email: email.trim(),
        siteId,
        duration,
        ...(duration === "date" && until ? { until: until.toISOString() } : {}),
        payPerTrip,
      });
      setCreated({ staffUserId: out.grant.staffUserId, name: name.trim() });
    } catch (e) {
      fail("Could not add them", e);
      setSaving(false);
    }
  };

  return (
    <Sheet title="Add a temporary rider" onClose={() => !saving && onClose()}>
      <Text style={styles.sub}>
        Step {step + 1} of {STEPS.length}: {STEPS[step]}
      </Text>
      <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
        {step === 0 ? (
          <>
            <InputField label="Name" value={name} onChange={setName} maxLength={160} />
            <InputField label="Email" value={email} onChange={setEmail} keyboard="email-address" maxLength={255} />
            {sites.length > 1 ? <ChoiceField label="Site" value={siteId} choices={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={setSiteId} /> : null}
          </>
        ) : null}
        {step === 1 ? (
          <>
            <ChoiceField label="How long" value={duration} choices={(Object.keys(DURATION_LABEL) as AccessDuration[]).map((d) => ({ value: d, label: DURATION_LABEL[d] }))} onChange={(v) => setDuration(v as AccessDuration)} />
            {duration === "date" ? <InputField label="Last day (YYYY-MM-DD)" value={date} onChange={setDate} maxLength={10} /> : null}
            <Text style={styles.sub}>Their access ends by itself. Someone on the road finishes that delivery first.</Text>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <View style={styles.row}>
              <Text style={styles.line}>Pay them per trip</Text>
              <Switch value={payPerTrip} onValueChange={setPayPerTrip} />
            </View>
            <Text style={styles.sub}>The amount comes from the site&apos;s pay rule in Settings. Nothing is paid through the app: you settle up with them afterwards.</Text>
          </>
        ) : null}
      </ScrollView>
      {blocked ? <Text style={styles.sub}>{blocked}</Text> : null}
      <View style={styles.row}>
        {step > 0 ? (
          <Button variant="outline" fullWidth={false} style={styles.grow} disabled={saving} onPress={() => setStep(step - 1)}>
            Back
          </Button>
        ) : null}
        {step === STEPS.length - 1 ? (
          <Button fullWidth={false} style={styles.grow} loading={saving} disabled={saving} onPress={() => void save()}>
            Add and show the code
          </Button>
        ) : (
          <Button fullWidth={false} style={styles.grow} disabled={!!blocked} onPress={() => setStep(step + 1)}>
            Next
          </Button>
        )}
      </View>
    </Sheet>
  );
}

/** The code the new rider scans, the word they read back, and approve or reject once they have scanned. */
function CodeSheet({ token, staffUserId, name, onClose }: { token: string; staffUserId: string; name: string; onClose: () => void }) {
  useThemeVersion();
  const [svg, setSvg] = useState<string | null>(null);
  const [grant, setGrant] = useState<StaffGrant | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    revealStaffOnboardingCode(token, staffUserId)
      .then(async (g) => {
        if (!live) return;
        setGrant(g);
        setSvg(await fetchStaffOnboardingQrSvg(token, staffUserId));
      })
      .catch((e) => fail("Could not show the code", e));
    const t = setInterval(() => {
      getStaffOnboardingStatus(token, staffUserId)
        .then((r) => live && r.grant && setGrant(r.grant))
        .catch(() => undefined);
    }, 4000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [token, staffUserId]);

  const answer = async (approve: boolean) => {
    if (busy || !grant) return;
    setBusy(true);
    try {
      setGrant(approve ? await approveStaffOnboarding(token, grant.id) : await rejectStaffOnboarding(token, grant.id, "Word did not match"));
    } catch (e) {
      fail("Could not answer", e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={`${name} scans this code`} onClose={onClose}>
      {!svg || !grant ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <ScrollView style={styles.body} contentContainerStyle={styles.stack}>
          <ScanPanel
            qrSvg={svg}
            expiresAt={grant.expiresAt}
            wordLabel="They should read this back"
            matchWord={grant.matchWord}
            steps={[{ title: `${name.split(" ")[0]} opens Šoma360 and taps I'm new, then scans this code` }, { title: "They read the word back to you" }, { title: "You approve, only if the word matches" }]}
          >
            {grant.status === "pending" ? <Text style={styles.sub}>Waiting for them to scan...</Text> : null}
            {grant.status === "scanned" ? (
              <View style={styles.row}>
                <Button fullWidth={false} style={styles.grow} loading={busy} disabled={busy} onPress={() => void answer(true)}>
                  Approve
                </Button>
                <Button variant="outline" fullWidth={false} style={styles.grow} disabled={busy} onPress={() => void answer(false)}>
                  Reject
                </Button>
              </View>
            ) : null}
            {grant.status === "approved" ? <Text style={styles.title}>Approved. They can set their password now.</Text> : null}
            {grant.status === "rejected" || grant.status === "revoked" ? <Text style={styles.sub}>This code is no longer valid.</Text> : null}
          </ScanPanel>
        </ScrollView>
      )}
      <Button variant="outline" onPress={onClose}>
        Done
      </Button>
    </Sheet>
  );
}

/** A rider's own earnings: today, and what is still to be settled. Only shown to someone on per-trip pay or owed. */
export function EarningsCard({ token }: { token: string }) {
  useThemeVersion();
  const [e, setE] = useState<Earnings | null>(null);
  useEffect(() => {
    getMyEarnings(token).then(setE).catch(() => setE(null));
  }, [token]);
  if (!e) return null;
  const pay = e.payPerTrip || e.owedCents > 0;
  if (!pay && e.rating.count === 0) return null;
  return (
    <View style={styles.card}>
      {pay ? (
        <>
          <Text style={styles.title}>Your earnings</Text>
          <Text style={styles.line}>
            Today: {e.today.trips} trips, {randsText(e.today.payCents + e.today.tipsCents)}
          </Text>
          <Text style={styles.sub}>
            Not yet settled: {e.trips} trips, {randsText(e.owedCents)} ({randsText(e.payCents)} pay, {randsText(e.tipsCents)} tips)
          </Text>
        </>
      ) : null}
      {e.rating.count > 0 ? <Text style={pay ? styles.line : styles.title}>{riderRatingText(e.rating)}</Text> : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    body: { maxHeight: 460 },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
    heading: { flex: 1, fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    searchBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md, backgroundColor: colors.card },
    search: { flex: 1, paddingVertical: spacing.sm, fontSize: typography.body, color: colors.foreground },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    line: { fontSize: typography.body, color: colors.foreground },
    danger: { fontSize: typography.body, fontWeight: "600", color: colors.destructive },
    pill: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
  }),
);
