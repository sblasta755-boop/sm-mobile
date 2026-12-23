import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { ChoiceField } from "@/components/labels/common";
import { InputField } from "@/components/labels/fields";
import { getDeliveryRoles, getSiteDeliverySettings, listDeliveryManagers, setDeliveryCanRide, updateDeliveryConfig, updateDeliveryRoles } from "@/api/client";
import { SiteDeliverySheet } from "@/components/delivery/SiteDeliverySheet";
import { DEFAULT_POOL_SETTINGS, poolPreviewOn, poolSettingsProblem, setPoolPreviewOn } from "@/domain/pool";
import { describeRule, radiusText, retentionProblem, routingLine, toCents, type DeliveryConfig, type DeliveryManager, type DeliveryMe, type DeliveryRoles, type ProofMode, type SiteDeliverySettings } from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");
const PROOF: { value: ProofMode; label: string }[] = [
  { value: "code", label: "The 4-digit code from the customer" },
  { value: "photo", label: "A photo of the handover" },
  { value: "either", label: "Either the code or a photo" },
];

/** Managers and owners who may also deliver, with a search field because an organisation can have many. */
function ManagersWhoRide({ token }: { token: string }) {
  useThemeVersion();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<DeliveryManager[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      listDeliveryManagers(token, q.trim()).then(setRows).catch((e) => fail("Could not load people", e));
    }, 250);
    return () => clearTimeout(t);
  }, [token, q]);

  const flip = async (row: DeliveryManager, on: boolean) => {
    if (busy) return;
    setBusy(row.id);
    try {
      await setDeliveryCanRide(token, row.id, on);
      setRows((all) => all?.map((r) => (r.id === row.id ? { ...r, canRide: on } : r)) ?? null);
    } catch (e) {
      fail("Could not save", e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Managers who also deliver</Text>
      <Text style={styles.sub}>Let an owner or manager deliver from their own account. They switch it on from the Deliveries screen when they set off.</Text>
      <TextInput
        style={styles.search}
        accessibilityLabel="Search people"
        placeholder="Search people"
        placeholderTextColor={colors.mutedForeground}
        maxLength={60}
        value={q}
        onChangeText={setQ}
      />
      {!rows ? <ActivityIndicator color={colors.primary} /> : null}
      {rows?.map((row) => (
        <View key={row.id} style={styles.row}>
          <Text style={styles.label}>{row.name}</Text>
          {busy === row.id ? <ActivityIndicator color={colors.primary} /> : <Switch value={row.canRide} onValueChange={(on) => void flip(row, on)} />}
        </View>
      ))}
      {rows?.length === 0 ? <Text style={styles.sub}>Nobody found.</Text> : null}
    </View>
  );
}

/** Who rides and how a delivery is proved. */
export function DeliverySettingsPanel({
  token,
  me,
  sites,
  onConfig,
}: {
  token: string;
  me: DeliveryMe;
  sites: { id: string; name: string }[];
  onConfig: (c: DeliveryConfig) => void;
}) {
  useThemeVersion();
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [site, setSite] = useState<SiteDeliverySettings | null>(null);
  const [siteLoading, setSiteLoading] = useState(false);
  const [editing, setEditing] = useState(false);

  const [roles, setRoles] = useState<DeliveryRoles | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [tipsOn, setTipsOn] = useState(true);
  const [poolOn, setPoolOn] = useState(false);
  const [poolMax, setPoolMax] = useState("85");
  const [poolAfter, setPoolAfter] = useState("10");
  const [poolPreviewState, setPoolPreviewState] = useState(poolPreviewOn());
  const [autoRefund, setAutoRefund] = useState(true);
  const [days, setDays] = useState(String(me.config.locationDays ?? 7));

  useEffect(() => {
    if (!me.canChooseRoles) return;
    getDeliveryRoles(token)
      .then((r) => {
        setRoles(r);
        setChosen(r.roles.filter((x) => x.on).map((x) => x.key));
      })
      .catch((e) => fail("Could not load roles", e));
  }, [token, me.canChooseRoles]);

  useEffect(() => {
    if (!siteId) return;
    setSiteLoading(true);
    setSite(null);
    getSiteDeliverySettings(token, siteId)
      .then(setSite)
      .catch((e) => fail("Could not load this site's delivery settings", e))
      .finally(() => setSiteLoading(false));
  }, [token, siteId]);

  const saveConfig = async (patch: Partial<DeliveryConfig>) => {
    if (savingConfig) return;
    setSavingConfig(true);
    try {
      onConfig(await updateDeliveryConfig(token, patch));
    } catch (e) {
      fail("Could not save", e);
    } finally {
      setSavingConfig(false);
    }
  };

  const saved = roles?.roles.filter((r) => r.on).map((r) => r.key) ?? [];
  const dirty = [...saved].sort().join(",") !== [...chosen].sort().join(",");
  const saveRoles = async () => {
    if (savingRoles) return;
    setSavingRoles(true);
    try {
      const r = await updateDeliveryRoles(token, chosen);
      setRoles(r);
      setChosen(r.roles.filter((x) => x.on).map((x) => x.key));
    } catch (e) {
      fail("Could not save", e);
    } finally {
      setSavingRoles(false);
    }
  };

  return (
    <View style={styles.stack}>
      {sites.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>Where and when each site delivers</Text>
          <Text style={styles.sub}>The delivery area, hours and fee for a site. A site delivers only once you switch it on.</Text>
          {sites.length > 1 ? (
            <ChoiceField label="Site" value={siteId} choices={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={setSiteId} />
          ) : null}
          {siteLoading ? <ActivityIndicator color={colors.primary} /> : null}
          {site ? (
            <>
              <Text style={styles.label}>Delivery: {site.enabled ? "On" : "Off"}</Text>
              <Text style={styles.label}>Area: {site.area ? `Up to ${radiusText(site.area.radiusM)}` : "Not set"}</Text>
              <Text style={styles.label}>Fee: {describeRule(site.feeRule)}</Text>
              <Text style={styles.label}>Distances: {routingLine(site.routing)}</Text>
              <Button onPress={() => setEditing(true)}>{site.configured ? "Change" : "Set up"}</Button>
            </>
          ) : null}
          {editing && site ? (
            <SiteDeliverySheet
              token={token}
              settings={site}
              onClose={() => setEditing(false)}
              onSaved={(s) => {
                setSite(s);
                setEditing(false);
              }}
            />
          ) : null}
        </View>
      ) : null}
      <View style={styles.card}>
        <Text style={styles.title}>Proof of delivery</Text>
        <Text style={styles.sub}>How a rider shows the delivery reached the right person.</Text>
        <ChoiceField label="Proof" value={me.config.proofMode} choices={PROOF} onChange={(v) => void saveConfig({ proofMode: v as ProofMode })} />
        <View style={styles.row}>
          <Text style={styles.label}>Allow cash to be collected at the door</Text>
          <Switch value={me.config.cashAllowed} disabled={savingConfig} onValueChange={(on) => void saveConfig({ cashAllowed: on })} />
        </View>
      </View>
      <View style={styles.card}>
        <Text style={styles.title}>Soma rider pool and directory</Text>
        <Text style={styles.sub}>Independent riders from the pool, and a public listing. Not available yet. Preview: nothing here is saved.</Text>
        <View style={styles.row}>
          <Text style={[styles.label, { flex: 1 }]}>Use Soma riders when I have none free</Text>
          <Switch value={poolOn} onValueChange={setPoolOn} />
        </View>
        {poolOn ? (
          <>
            <InputField label="Most I will pay for one trip (rand)" value={poolMax} onChange={setPoolMax} keyboard="decimal-pad" maxLength={7} />
            <InputField label="Ask the pool after (minutes with no rider)" value={poolAfter} onChange={setPoolAfter} keyboard="number-pad" maxLength={2} />
            {poolSettingsProblem({ ...DEFAULT_POOL_SETTINGS, maxPerTripCents: toCents(poolMax), autoAskAfterMinutes: Number(poolAfter) }) ? (
              <Text style={styles.sub}>{poolSettingsProblem({ ...DEFAULT_POOL_SETTINGS, maxPerTripCents: toCents(poolMax), autoAskAfterMinutes: Number(poolAfter) })}</Text>
            ) : null}
          </>
        ) : null}
        <Text style={styles.sub}>The public directory page is on the web app.</Text>
        <View style={styles.row}>
          <Text style={[styles.label, { flex: 1 }]}>Show the pool and directory screens with sample data</Text>
          <Switch value={poolPreviewState} onValueChange={(on) => { setPoolPreviewOn(on); setPoolPreviewState(on); }} />
        </View>
      </View>
      <View style={styles.card}>
        <Text style={styles.title}>Online payments</Text>
        <Text style={styles.sub}>Let customers pay now by card and tip the rider. Not connected yet.</Text>
        <Text style={styles.sub}>Preview. Nothing here is saved and nobody is charged.</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Payment provider: not connected</Text>
          <Button variant="outline" fullWidth={false} onPress={() => appAlert("Connect", "Connecting a payment provider is not available yet.")}>
            Connect
          </Button>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, { flex: 1 }]}>Let customers add a tip (goes to the rider)</Text>
          <Switch value={tipsOn} onValueChange={setTipsOn} />
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, { flex: 1 }]}>Refund automatically when an order is declined, cancelled, or fails before pick-up</Text>
          <Switch value={autoRefund} onValueChange={setAutoRefund} />
        </View>
      </View>
      <View style={styles.card}>
        <Text style={styles.title}>Rider location</Text>
        <Text style={styles.sub}>Riders share their position only while carrying a delivery. The route is kept for disputes, then deleted.</Text>
        <InputField
          label="Days a route is kept after a delivery (1 to 90)"
          value={days}
          onChange={setDays}
          keyboard="number-pad"
          maxLength={2}
        />
        <Button
          variant="outline"
          fullWidth={false}
          loading={savingConfig}
          disabled={savingConfig || Number(days) === me.config.locationDays}
          onPress={() => {
            const bad = retentionProblem(Number(days));
            if (bad) return appAlert("Route days", bad);
            void saveConfig({ locationDays: Number(days) });
          }}
        >
          Save
        </Button>
      </View>
      {me.canChooseRoles ? <ManagersWhoRide token={token} /> : null}
      {me.canChooseRoles ? (
        <View style={styles.card}>
          <Text style={styles.title}>Rider roles</Text>
          <Text style={styles.sub}>The staff roles that ride. They get the Deliveries tab and can be given deliveries.</Text>
          {!roles ? <ActivityIndicator color={colors.primary} /> : null}
          {roles?.roles.map((role) => (
            <View key={role.key} style={styles.row}>
              <Text style={styles.label}>{role.label}</Text>
              <Switch
                value={chosen.includes(role.key)}
                onValueChange={(on) => setChosen(on ? Array.from(new Set([...chosen, role.key])) : chosen.filter((k) => k !== role.key))}
              />
            </View>
          ))}
          {roles ? (
            <Button loading={savingRoles} disabled={!dirty || savingRoles} onPress={() => void saveRoles()}>
              Save roles
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
    label: { flex: 1, fontSize: typography.body, color: colors.foreground },
    search: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: typography.body, color: colors.foreground },
  }),
);
