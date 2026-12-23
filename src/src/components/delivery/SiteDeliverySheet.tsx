import { useEffect, useState } from "react";
import { ScrollView, Share, StyleSheet, Switch, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { SpecialDays } from "@/components/delivery/SpecialDays";
import { ChoiceField } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import { listDeliveryRiders, updateSiteDeliverySettings } from "@/api/client";
import {
  DELIVERY_DAYS,
  centsToInput,
  describeRule,
  feeDraftFromRule,
  feeDraftProblem,
  feeRuleFromDraft,
  hoursProblem,
  parseCoordinate,
  payRuleFromDraft,
  radiusText,
  randsText,
  toCents,
  whoDeliversText,
  type DeliveryDay,
  type DeliveryHours,
  type DeliveryRider,
  type FeeDraft,
  type PaymentMode,
  type SpecialDay,
  type RiderMode,
  PAYMENT_LABEL,
  type SiteDeliverySettings,
  DISPATCH_CHOICES,
  runSettingsProblem,
  DISPATCH_HELP,
  dispatchSettingsProblem,
  type DispatchMode,
} from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const STEPS = ["On and hours", "Area", "Fee", "Basket and prep", "Who delivers", "Special days", "Rider pay", "Online orders", "Review"];
const DEFAULT_WINDOW: [string, string] = ["09:00", "17:00"];
const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

/** Where, when and for how much one site delivers, in nine short steps. Nothing is saved until the last one. */
export function SiteDeliverySheet({
  token,
  settings,
  onClose,
  onSaved,
}: {
  token: string;
  settings: SiteDeliverySettings;
  onClose: () => void;
  onSaved: (s: SiteDeliverySettings) => void;
}) {
  useThemeVersion();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [hours, setHours] = useState<DeliveryHours>(settings.hours);
  const [lat, setLat] = useState(String(settings.area?.centre.lat ?? settings.sitePoint?.lat ?? ""));
  const [lng, setLng] = useState(String(settings.area?.centre.lng ?? settings.sitePoint?.lng ?? ""));
  const [radiusKm, setRadiusKm] = useState(settings.area ? String(settings.area.radiusM / 1000) : "");
  const [fee, setFee] = useState<FeeDraft>(feeDraftFromRule(settings.feeRule));
  const [paying, setPaying] = useState(Boolean((settings.riderPayRule as { kind?: string }).kind));
  const [pay, setPay] = useState<FeeDraft>(feeDraftFromRule(settings.riderPayRule));
  const [minBasket, setMinBasket] = useState(centsToInput(settings.minBasketCents));
  const [prep, setPrep] = useState(String(settings.prepMinutes));
  const extra = settings.extra as { riderMode?: RiderMode; selfRiderId?: string | null; showDriverAs?: "rider" | "owner"; maxConcurrentPerRider?: number; dispatch?: DispatchMode; liveTracking?: boolean; runs?: boolean; maxRunSize?: number; runGapMetres?: number; runWindowMinutes?: number; runMaxWaitMinutes?: number; offerSeconds?: number; stuckNewMinutes?: number; stuckAssignedMinutes?: number; outBehaviour?: "pause" | "hold"; staffedWhileOut?: boolean; tableServiceLink?: boolean; acceptOrders?: boolean; orderAnswerMinutes?: number; paymentModes?: PaymentMode[] };
  const [specialDays, setSpecialDays] = useState<SpecialDay[]>(settings.days);
  const [riderMode, setRiderMode] = useState<RiderMode>(extra.riderMode ?? "team");
  const [selfRiderId, setSelfRiderId] = useState(extra.selfRiderId ?? "");
  const [showDriverAs, setShowDriverAs] = useState<"rider" | "owner">(extra.showDriverAs ?? "rider");
  const [dispatch, setDispatch] = useState<DispatchMode>(extra.dispatch ?? "manual");
  const [offerSecs, setOfferSecs] = useState(String(extra.offerSeconds ?? 90));
  const [stuckNew, setStuckNew] = useState(String(extra.stuckNewMinutes ?? 10));
  const [stuckAssigned, setStuckAssigned] = useState(String(extra.stuckAssignedMinutes ?? 20));
  const [liveTracking, setLiveTracking] = useState(extra.liveTracking ?? true);
  const [runsOn, setRunsOn] = useState(extra.runs ?? false);
  const [runSize, setRunSize] = useState(String(extra.maxRunSize ?? 3));
  const [runGap, setRunGap] = useState(String(extra.runGapMetres ?? 1500));
  const [runWindow, setRunWindow] = useState(String(extra.runWindowMinutes ?? 15));
  const [runWait, setRunWait] = useState(String(extra.runMaxWaitMinutes ?? 25));
  const [maxAtOnce, setMaxAtOnce] = useState(String(extra.maxConcurrentPerRider ?? 1));
  const [outBehaviour, setOutBehaviour] = useState<"pause" | "hold">(extra.outBehaviour ?? "pause");
  const [staffed, setStaffed] = useState(extra.staffedWhileOut ?? false);
  const [link, setLink] = useState(extra.tableServiceLink ?? false);
  const [acceptOrders, setAcceptOrders] = useState(extra.acceptOrders ?? false);
  const [answerMin, setAnswerMin] = useState(String(extra.orderAnswerMinutes ?? 10));
  const [modes, setModes] = useState<PaymentMode[]>(extra.paymentModes ?? ["cash_on_delivery", "card_at_door"]);
  const [riders, setRiders] = useState<DeliveryRider[]>([]);

  useEffect(() => {
    listDeliveryRiders(token, settings.siteId).then(setRiders).catch(() => setRiders([]));
  }, [token, settings.siteId]);
  const maxN = Number(maxAtOnce);
  const maxProblem =
    runSettingsProblem(riderMode === "team" && runsOn, Number(runSize), Number(runGap), Number(runWindow), Number(runWait)) ||
    (!Number.isInteger(maxN) || maxN < 1 || maxN > 20 ? "Deliveries at once is 1 to 20" : null) ||
    dispatchSettingsProblem(riderMode === "team" ? dispatch : "manual", Number(offerSecs), Number(stuckNew), Number(stuckAssigned));
  const answerN = Number(answerMin);
  const ordersProblem = !Number.isInteger(answerN) || answerN < 1 || answerN > 60 ? "The answer time is 1 to 60 minutes" : modes.length === 0 ? "Choose at least one way to pay" : null;
  const selfName = riders.find((r) => r.id === selfRiderId)?.name ?? "";

  const latN = parseCoordinate(lat, 90);
  const lngN = parseCoordinate(lng, 180);
  const radiusN = Number(radiusKm.replace(",", "."));
  const radiusM = Number.isFinite(radiusN) && radiusN > 0 ? Math.round(radiusN * 1000) : null;
  const areaProblem =
    latN === null || lngN === null
      ? "Enter the centre's latitude and longitude"
      : radiusM === null || radiusM < 100 || radiusM > 100000
        ? "The radius must be between 0.1 km and 100 km"
        : null;
  const feeProblem = feeDraftProblem(fee, radiusM);
  const payProblem = paying ? feeDraftProblem(pay, radiusM) : null;
  const prepN = Number(prep);
  const prepProblem = !Number.isInteger(prepN) || prepN < 1 || prepN > 240 ? "Preparation time is 1 to 240 minutes" : null;
  const timesProblem = hoursProblem(hours);
  const blocked = [timesProblem, areaProblem, feeProblem, prepProblem, maxProblem, null, payProblem, ordersProblem][step] ?? null;
  const last = step === STEPS.length - 1;

  const setWindow = (day: DeliveryDay, i: number, at: 0 | 1, value: string) => {
    const next = (hours[day] ?? []).map((w) => [...w] as [string, string]);
    next[i][at] = value;
    setHours({ ...hours, [day]: next });
  };
  const addWindow = (day: DeliveryDay) => setHours({ ...hours, [day]: [...(hours[day] ?? []), [...DEFAULT_WINDOW] as [string, string]] });
  const removeWindow = (day: DeliveryDay, i: number) => {
    const rest = (hours[day] ?? []).filter((_, j) => j !== i);
    const next = { ...hours };
    if (rest.length) next[day] = rest;
    else delete next[day];
    setHours(next);
  };
  const sameEveryDay = () => {
    const source = hours.mon ?? [[...DEFAULT_WINDOW] as [string, string]];
    setHours(Object.fromEntries(DELIVERY_DAYS.map((d) => [d.key, source.map((w) => [...w])])) as DeliveryHours);
  };

  const save = async () => {
    if (saving || areaProblem || feeProblem || prepProblem || timesProblem || maxProblem || ordersProblem || payProblem) return;
    setSaving(true);
    try {
      const saved = await updateSiteDeliverySettings(token, settings.siteId, {
        enabled,
        hours,
        area: { centre: { lat: latN, lng: lngN }, radiusM },
        feeRule: feeRuleFromDraft(fee),
        minBasketCents: toCents(minBasket),
        prepMinutes: prepN,
        riderPayRule: paying ? payRuleFromDraft(pay) : {},
        days: specialDays,
        extra: {
          riderMode,
          selfRiderId: riderMode === "self" && selfRiderId ? selfRiderId : null,
          showDriverAs,
          maxConcurrentPerRider: maxN,
          dispatch: riderMode === "team" ? dispatch : "manual",
          liveTracking,
          runs: riderMode === "team" && runsOn,
          maxRunSize: Number(runSize),
          runGapMetres: Number(runGap),
          runWindowMinutes: Number(runWindow),
          runMaxWaitMinutes: Number(runWait),
          offerSeconds: Number(offerSecs),
          stuckNewMinutes: Number(stuckNew),
          stuckAssignedMinutes: Number(stuckAssigned),
          outBehaviour,
          staffedWhileOut: staffed,
          tableServiceLink: settings.tableServiceOn ? link : false,
          acceptOrders,
          orderAnswerMinutes: answerN,
          paymentModes: modes,
        },
      });
      onSaved(saved);
    } catch (e) {
      fail("Could not save", e);
      setSaving(false);
    }
  };

  const setBand = (i: number, patch: Partial<{ km: string; fee: string }>) =>
    setFee({ ...fee, bands: fee.bands.map((b, j) => (j === i ? { ...b, ...patch } : b)) });

  return (
    <Sheet title={`Delivery at ${settings.siteName}`} onClose={() => !saving && onClose()}>
      <View style={styles.bars} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }}>
        {STEPS.map((s, i) => (
          <View key={s} style={[styles.bar, i <= step && styles.barOn]} />
        ))}
      </View>
      <Text style={styles.muted}>
        Step {step + 1} of {STEPS.length}: {STEPS[step]}
      </Text>
      <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
        {step === 0 ? (
          <>
            <View style={styles.row}>
              <Text style={styles.label}>Deliver from this site</Text>
              <Switch value={enabled} onValueChange={setEnabled} />
            </View>
            <Text style={styles.muted}>No times set means any time while delivery is on.</Text>
            <Button variant="outline" onPress={sameEveryDay}>
              Same every day
            </Button>
            {DELIVERY_DAYS.map((day) => (
              <View key={day.key} style={styles.day}>
                <View style={styles.row}>
                  <Text style={styles.label}>{day.label}</Text>
                  {(hours[day.key]?.length ?? 0) < 3 ? (
                    <Button variant="outline" fullWidth={false} onPress={() => addWindow(day.key)}>
                      Add a time
                    </Button>
                  ) : null}
                </View>
                {(hours[day.key] ?? []).map((w, i) => (
                  <View key={i} style={styles.row}>
                    <View style={styles.grow}>
                      <InputField label="Opens (HH:MM)" value={w[0]} onChange={(v) => setWindow(day.key, i, 0, v)} maxLength={5} />
                    </View>
                    <View style={styles.grow}>
                      <InputField label="Closes (HH:MM)" value={w[1]} onChange={(v) => setWindow(day.key, i, 1, v)} maxLength={5} />
                    </View>
                    <Button variant="outline" fullWidth={false} onPress={() => removeWindow(day.key, i)}>
                      Remove
                    </Button>
                  </View>
                ))}
              </View>
            ))}
          </>
        ) : null}
        {step === 1 ? (
          <>
            {settings.sitePoint ? (
              <Button
                variant="outline"
                onPress={() => {
                  setLat(String(settings.sitePoint?.lat ?? ""));
                  setLng(String(settings.sitePoint?.lng ?? ""));
                }}
              >
                {"Use this site's location"}
              </Button>
            ) : null}
            <InputField label="Latitude" value={lat} onChange={setLat} keyboard="numbers-and-punctuation" maxLength={20} />
            <InputField label="Longitude" value={lng} onChange={setLng} keyboard="numbers-and-punctuation" maxLength={20} />
            <InputField label="Delivers up to (km from the centre)" value={radiusKm} onChange={setRadiusKm} keyboard="decimal-pad" maxLength={8} />
            {radiusM !== null && !areaProblem ? <Text style={styles.muted}>Delivers up to {radiusText(radiusM)}.</Text> : null}
          </>
        ) : null}
        {step === 2 ? (
          <>
            <View style={styles.row}>
              <Button variant={fee.kind === "flat" ? "primary" : "outline"} fullWidth={false} style={styles.grow} onPress={() => setFee({ ...fee, kind: "flat" })}>
                One flat fee
              </Button>
              <Button variant={fee.kind === "bands" ? "primary" : "outline"} fullWidth={false} style={styles.grow} onPress={() => setFee({ ...fee, kind: "bands" })}>
                By distance
              </Button>
            </View>
            {fee.kind === "flat" ? (
              <InputField label="Delivery fee (R)" value={fee.flat} onChange={(v) => setFee({ ...fee, flat: v })} keyboard="decimal-pad" maxLength={12} />
            ) : (
              <>
                {fee.bands.map((band, i) => (
                  <View key={i} style={styles.row}>
                    <View style={styles.grow}>
                      <InputField label="Up to (km)" value={band.km} onChange={(v) => setBand(i, { km: v })} keyboard="decimal-pad" maxLength={8} />
                    </View>
                    <View style={styles.grow}>
                      <InputField label="Fee (R)" value={band.fee} onChange={(v) => setBand(i, { fee: v })} keyboard="decimal-pad" maxLength={12} />
                    </View>
                    {fee.bands.length > 1 ? (
                      <Button variant="outline" fullWidth={false} onPress={() => setFee({ ...fee, bands: fee.bands.filter((_, j) => j !== i) })}>
                        Remove
                      </Button>
                    ) : null}
                  </View>
                ))}
                {fee.bands.length < 10 ? (
                  <Button variant="outline" onPress={() => setFee({ ...fee, bands: [...fee.bands, { km: "", fee: "" }] })}>
                    Add a band
                  </Button>
                ) : null}
              </>
            )}
            <InputField label="Free delivery over (R, optional)" value={fee.freeOver} onChange={(v) => setFee({ ...fee, freeOver: v })} keyboard="decimal-pad" maxLength={12} />
          </>
        ) : null}
        {step === 3 ? (
          <>
            <InputField label="Minimum order (R, optional)" value={minBasket} onChange={setMinBasket} keyboard="decimal-pad" maxLength={12} />
            <InputField label="Preparation time (minutes)" value={prep} onChange={setPrep} keyboard="number-pad" maxLength={3} />
          </>
        ) : null}
        {step === 4 ? (
          <>
            <ChoiceField
              label="How deliveries are given out"
              value={riderMode}
              choices={[
                { value: "team", label: "A dispatcher gives each order to a rider" },
                { value: "self", label: "I deliver myself, orders go straight to the driver" },
              ]}
              onChange={(v) => {
                setRiderMode(v as RiderMode);
                setShowDriverAs(v === "self" ? "owner" : "rider");
              }}
            />
            {riderMode === "team" ? (
              <>
                <ChoiceField label="How jobs are given out" value={dispatch} choices={DISPATCH_CHOICES} onChange={(v) => setDispatch(v as DispatchMode)} />
                <Text style={styles.muted}>{DISPATCH_HELP[dispatch]} You can always give a job to someone by hand.</Text>
                {dispatch === "offer" ? <InputField label="Seconds a rider has to answer (30 to 300)" value={offerSecs} onChange={setOfferSecs} keyboard="number-pad" maxLength={3} /> : null}
                {dispatch !== "manual" ? (
                  <>
                    <InputField label="Warn if no rider after (minutes)" value={stuckNew} onChange={setStuckNew} keyboard="number-pad" maxLength={3} />
                    <InputField label="Warn if not picked up after (minutes)" value={stuckAssigned} onChange={setStuckAssigned} keyboard="number-pad" maxLength={3} />
                  </>
                ) : null}
              </>
            ) : null}
            <View style={styles.row}>
              <Text style={[styles.label, styles.grow]}>Let customers see the rider on a map (after pick-up, if the rider allows it)</Text>
              <Switch value={liveTracking} onValueChange={setLiveTracking} />
            </View>
            {riderMode === "team" ? (
              <>
                <View style={styles.row}>
                  <Text style={[styles.label, styles.grow]}>Suggest putting nearby orders on one trip</Text>
                  <Switch value={runsOn} onValueChange={setRunsOn} />
                </View>
                <Text style={styles.muted}>
                  You are shown two or three orders that can share a trip and decide. Nothing is grouped by itself, and each customer still gets their own code and proof.
                </Text>
                {runsOn ? (
                  <>
                    <InputField label="Jobs on a trip (2 to 4)" value={runSize} onChange={setRunSize} keyboard="number-pad" maxLength={1} />
                    <InputField label="Furthest apart (metres)" value={runGap} onChange={setRunGap} keyboard="number-pad" maxLength={4} />
                    <InputField label="Made within (minutes)" value={runWindow} onChange={setRunWindow} keyboard="number-pad" maxLength={2} />
                    <InputField label="Nobody waiting over (minutes)" value={runWait} onChange={setRunWait} keyboard="number-pad" maxLength={2} />
                  </>
                ) : null}
              </>
            ) : null}
            {riderMode === "self" ? (
              <>
                <ChoiceField
                  label="Who delivers"
                  value={selfRiderId}
                  choices={[{ value: "", label: "Whoever is delivering at the time" }, ...riders.map((r) => ({ value: r.id, label: r.name }))]}
                  onChange={setSelfRiderId}
                />
                <Text style={styles.muted}>An owner or manager shows up here once an administrator lets them deliver, under Settings.</Text>
              </>
            ) : null}
            {riderMode === "self" ? (
              <>
                <ChoiceField
                  label="While I am out on a delivery"
                  value={outBehaviour}
                  choices={[
                    { value: "pause", label: "Pause new orders until I am back" },
                    { value: "hold", label: "Take orders and look at them when I am back" },
                  ]}
                  onChange={(v) => setOutBehaviour(v as "pause" | "hold")}
                />
                <View style={styles.row}>
                  <Text style={styles.label}>Someone is always here while I am out</Text>
                  <Switch value={staffed} onValueChange={setStaffed} />
                </View>
                <Text style={styles.muted}>Anyone assigned to this site who is clocked in also counts as someone here.</Text>
              </>
            ) : null}
            <InputField label="Deliveries a person carries at once" value={maxAtOnce} onChange={setMaxAtOnce} keyboard="number-pad" maxLength={2} />
            <ChoiceField
              label="Tell the customer"
              value={showDriverAs}
              choices={[
                { value: "rider", label: "Your rider is Sipho" },
                { value: "owner", label: "Sipho is bringing your order" },
              ]}
              onChange={(v) => setShowDriverAs(v as "rider" | "owner")}
            />
          </>
        ) : null}
        {step === 5 ? <SpecialDays token={token} days={specialDays} onChange={setSpecialDays} /> : null}
        {step === 6 ? (
          <>
            <View style={styles.row}>
              <Text style={styles.label}>Pay riders per trip at this site</Text>
              <Switch value={paying} onValueChange={setPaying} />
            </View>
            {paying ? (
              <>
                <View style={styles.row}>
                  <Button variant={pay.kind === "flat" ? "primary" : "outline"} fullWidth={false} style={styles.grow} onPress={() => setPay({ ...pay, kind: "flat" })}>
                    One flat amount
                  </Button>
                  <Button variant={pay.kind === "bands" ? "primary" : "outline"} fullWidth={false} style={styles.grow} onPress={() => setPay({ ...pay, kind: "bands" })}>
                    By distance
                  </Button>
                </View>
                {pay.kind === "flat" ? (
                  <InputField label="Pay per trip (R)" value={pay.flat} onChange={(v) => setPay({ ...pay, flat: v })} keyboard="decimal-pad" maxLength={12} />
                ) : (
                  <>
                    {pay.bands.map((band, i) => (
                      <View key={i} style={styles.row}>
                        <View style={styles.grow}>
                          <InputField label="Up to (km)" value={band.km} onChange={(v) => setPay({ ...pay, bands: pay.bands.map((b, j) => (j === i ? { ...b, km: v } : b)) })} keyboard="decimal-pad" maxLength={8} />
                        </View>
                        <View style={styles.grow}>
                          <InputField label="Pay (R)" value={band.fee} onChange={(v) => setPay({ ...pay, bands: pay.bands.map((b, j) => (j === i ? { ...b, fee: v } : b)) })} keyboard="decimal-pad" maxLength={12} />
                        </View>
                        {pay.bands.length > 1 ? (
                          <Button variant="outline" fullWidth={false} onPress={() => setPay({ ...pay, bands: pay.bands.filter((_, j) => j !== i) })}>
                            Remove
                          </Button>
                        ) : null}
                      </View>
                    ))}
                    {pay.bands.length < 10 ? (
                      <Button variant="outline" onPress={() => setPay({ ...pay, bands: [...pay.bands, { km: "", fee: "" }] })}>
                        Add a band
                      </Button>
                    ) : null}
                  </>
                )}
                <Text style={styles.muted}>Paid only to riders marked as paid per trip. Each trip keeps the amount it was delivered under.</Text>
              </>
            ) : null}
          </>
        ) : null}
        {step === 7 ? (
          <>
            <View style={styles.row}>
              <Text style={styles.label}>Send delivery orders to the kitchen</Text>
              <Switch value={settings.tableServiceOn && link} disabled={!settings.tableServiceOn} onValueChange={setLink} />
            </View>
            <Text style={styles.muted}>
              {settings.tableServiceOn ? "Accepted orders go to the same kitchen and bar screens as table orders, tagged Delivery." : "Turn on table service first, then link delivery to it."}
            </Text>
            <View style={styles.row}>
              <Text style={styles.label}>Take orders on the ordering page</Text>
              <Switch value={acceptOrders} onValueChange={setAcceptOrders} />
            </View>
            {acceptOrders ? (
              <>
                <InputField label="Minutes to answer an order" value={answerMin} onChange={setAnswerMin} keyboard="number-pad" maxLength={2} />
                <Text style={styles.muted}>An order nobody answers in this time is declined for you.</Text>
                {(Object.keys(PAYMENT_LABEL) as PaymentMode[]).map((m) => (
                  <View key={m} style={styles.row}>
                    <Text style={styles.label}>{PAYMENT_LABEL[m]}</Text>
                    <Switch value={modes.includes(m)} onValueChange={(on) => setModes(on ? [...modes, m] : modes.filter((x) => x !== m))} />
                  </View>
                ))}
                {settings.orderUrl ? (
                  <>
                    <Text style={styles.line}>{settings.orderUrl}</Text>
                    <Button variant="outline" onPress={() => void Share.share({ message: `Order from us: ${settings.orderUrl}` })}>
                      Share the ordering link
                    </Button>
                  </>
                ) : (
                  <Text style={styles.muted}>The link appears here once you save.</Text>
                )}
              </>
            ) : null}
          </>
        ) : null}
        {step === 8 ? (
          <>
            <Text style={styles.line}>Special days: {specialDays.length ? `${specialDays.length} set` : "None"}</Text>
            <Text style={styles.line}>Online orders: {acceptOrders ? "On" : "Off"}</Text>
            <Text style={styles.line}>Who delivers: {whoDeliversText(riderMode, selfName, maxN)}</Text>
            <Text style={styles.line}>Delivery: {enabled ? "On" : "Off"}</Text>
            <Text style={styles.line}>Area: {radiusM ? `Up to ${radiusText(radiusM)}` : "Not set"}</Text>
            <Text style={styles.line}>Fee: {describeRule(feeProblem ? {} : feeRuleFromDraft(fee))}</Text>
            <Text style={styles.line}>Minimum order: {toCents(minBasket) ? randsText(toCents(minBasket)) : "None"}</Text>
            <Text style={styles.line}>Preparation: {prepN} min</Text>
            <Text style={styles.line}>Hours: {Object.keys(hours).length ? `${Object.keys(hours).length} days set` : "Any time"}</Text>
          </>
        ) : null}
      </ScrollView>
      {blocked ? <Text style={styles.muted}>{blocked}</Text> : null}
      <View style={styles.actions}>
        {step > 0 ? (
          <Button variant="outline" fullWidth={false} style={styles.grow} disabled={saving} onPress={() => setStep(step - 1)}>
            Back
          </Button>
        ) : null}
        {last ? (
          <Button fullWidth={false} style={styles.grow} loading={saving} disabled={saving} onPress={() => void save()}>
            Save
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

const styles = themedStyles(() =>
  StyleSheet.create({
    bars: { flexDirection: "row", gap: 4 },
    bar: { flex: 1, height: 4, borderRadius: radius.sm, backgroundColor: colors.muted },
    barOn: { backgroundColor: colors.primary },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    body: { maxHeight: 420 },
    stack: { gap: spacing.md, paddingVertical: spacing.sm },
    row: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: spacing.sm },
    day: { gap: spacing.sm },
    label: { flex: 1, fontSize: typography.body, color: colors.foreground },
    line: { fontSize: typography.body, color: colors.foreground },
    actions: { flexDirection: "row", gap: spacing.sm },
    grow: { flex: 1 },
  }),
);
