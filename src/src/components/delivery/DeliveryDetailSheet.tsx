import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { ChoiceField } from "@/components/labels/common";
import { RequestPoolSheet } from "@/components/delivery/RequestPoolSheet";
import { poolPreviewOn } from "@/domain/pool";
import { DeliveryMapView } from "@/components/delivery/DeliveryMapView";
import { InputField, Sheet } from "@/components/labels/fields";
import { StatusPill } from "@/components/delivery/parts";
import { assignDelivery, getDelivery, getJobOffers, getTrail, listDeliveryRiders, offerJobAgain, removeTripStop, setDeliveryStatus } from "@/api/client";
import { EVENT_LABEL, OFFER_OUTCOME_LABEL, stopText, type Trail, type JobOffer, riderLabel, type Delivery, type DeliveryMe, type DeliveryRider } from "@/domain/delivery";
import { formatMoney } from "@/domain/payment";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

function Place({ title, name, address, contact, notes }: { title: string; name: string; address: string; contact: string; notes?: string }) {
  return (
    <View style={styles.place}>
      <Text style={styles.heading}>{title}</Text>
      {name ? <Text style={styles.strong}>{name}</Text> : null}
      <Text style={styles.text}>{address || "No address given"}</Text>
      {contact ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`tel:${contact}`)}>
          <Text style={styles.link}>{contact}</Text>
        </Pressable>
      ) : null}
      {notes ? <Text style={styles.sub}>{notes}</Text> : null}
    </View>
  );
}

/** One delivery in full: where from and to, the rider and the customer's code, what has happened, and what a
 * dispatcher can still do. Every button locks until the server answers. */
export function DeliveryDetailSheet({
  token,
  id,
  me,
  onClose,
  onChanged,
}: {
  token: string;
  id: string;
  me: DeliveryMe;
  onClose: () => void;
  onChanged: () => void;
}) {
  useThemeVersion();
  const [d, setD] = useState<Delivery | null>(null);
  const [riders, setRiders] = useState<DeliveryRider[]>([]);
  const [busy, setBusy] = useState(false);
  const [offers, setOffers] = useState<JobOffer[]>([]);
  const [trail, setTrail] = useState<Trail | null>(null);
  const [askPool, setAskPool] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  // Moving a job that is already with someone needs a reason: who it goes to (null = back to the list) and why.
  const [move, setMove] = useState<{ riderId: string | null; why: string } | null>(null);

  const load = useCallback(() => {
    getDelivery(token, id)
      .then(setD)
      .catch((e) => {
        fail("Could not load the delivery", e);
        onClose();
      });
  }, [token, id, onClose]);
  useEffect(load, [load]);
  useEffect(() => {
    if (me.canDispatch) listDeliveryRiders(token, d?.siteId ?? null).then(setRiders).catch(() => setRiders([]));
  }, [token, me.canDispatch, d?.siteId]);

  const offered = d?.events?.some((e) => ["offered", "no_rider", "offer_accepted", "offer_declined", "offer_expired"].includes(e.kind));
  useEffect(() => {
    if (me.canDispatch && offered) getJobOffers(token, id).then(setOffers).catch(() => setOffers([]));
  }, [token, id, me.canDispatch, offered, d?.status]);

  const takeOut = async () => {
    if (busy || !d?.run) return;
    setBusy(true);
    try {
      await removeTripStop(token, d.run.id, d.id);
      load();
      onChanged();
    } catch (e) {
      fail("Could not take it off", e);
    } finally {
      setBusy(false);
    }
  };

  const showTrail = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setTrail(await getTrail(token, id)); // opening it is written to the audit trail on the server
    } catch (e) {
      fail("Could not load the route", e);
    } finally {
      setBusy(false);
    }
  };

  const offerAgain = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await offerJobAgain(token, id);
      load();
      onChanged();
    } catch (e) {
      fail("Could not offer this again", e);
    } finally {
      setBusy(false);
    }
  };

  const run = async (action: () => Promise<Delivery>) => {
    if (busy) return;
    setBusy(true);
    try {
      const changed = await action();
      setD(await getDelivery(token, changed.id));
      onChanged();
    } catch (e) {
      fail("Could not update the delivery", e);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!d) return;
    try {
      await Share.share({ message: `Follow your delivery: ${d.trackingUrl}` });
    } catch {
      // The person closed the share sheet.
    }
  };

  const dispatch = me.canDispatch && d && ["new", "assigned"].includes(d.status);

  return (
    <Sheet title={d?.reference || "Delivery"} onClose={() => !busy && onClose()}>
      {!d ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <ScrollView style={styles.body} contentContainerStyle={styles.stack} keyboardShouldPersistTaps="handled">
          <StatusPill status={d.status} />
          {d.itemsSummary ? <Text style={styles.text}>{d.itemsSummary}</Text> : null}
          <Place title="Collect from" name={d.pickup.name} address={d.pickup.address} contact={d.pickup.contact} />
          <Place title="Deliver to" name={d.dropoff.name} address={d.dropoff.address} contact={d.dropoff.contact} notes={d.dropoff.notes} />
          {d.note ? <Text style={styles.note}>{d.note}</Text> : null}
          <View style={styles.figures}>
            {[
              ["Fee", formatMoney(d.feeCents)],
              ["Cash due", formatMoney(d.cashDueCents)],
              ["Tip", formatMoney(d.tipCents)],
            ].map(([label, value]) => (
              <View key={label} style={styles.figure}>
                <Text style={styles.sub}>{label}</Text>
                <Text style={styles.strong}>{value}</Text>
              </View>
            ))}
          </View>
          {d.cashCollectedCents !== null ? <Text style={styles.text}>Cash collected: {formatMoney(d.cashCollectedCents)}</Text> : null}
          {d.failureReason ? <Text style={styles.danger}>Not delivered: {d.failureReason}</Text> : null}
          {d.proofCode && ["assigned", "picked_up", "arrived"].includes(d.status) ? (
            <Text style={styles.text}>
              Customer code: <Text style={styles.strong}>{d.proofCode}</Text>
            </Text>
          ) : null}

          {dispatch ? (
            <View style={styles.stack}>
              <ChoiceField
                label="Rider"
                value={d.riderId ?? ""}
                choices={[
                  ...(d.riderId ? [] : [{ value: "", label: "Choose a rider" }]),
                  ...riders.map((r) => ({ value: r.id, label: riderLabel(r) })),
                ]}
                onChange={(riderId) => {
                  if (!riderId || riderId === d.riderId) return;
                  if (d.status === "assigned") setMove({ riderId, why: "" });
                  else void run(() => assignDelivery(token, d.id, riderId));
                }}
              />
              {d.status === "assigned" ? (
                <Button variant="outline" disabled={busy} onPress={() => setMove({ riderId: null, why: "" })}>
                  {`Take it off ${d.riderName}`}
                </Button>
              ) : null}
            </View>
          ) : d.riderName ? (
            <Text style={styles.text}>Rider: {d.riderName}</Text>
          ) : null}

          <View style={styles.actions}>
            {me.canDispatch && d.status === "new" && poolPreviewOn() ? (
              <Button variant="outline" fullWidth={false} onPress={() => setAskPool(true)}>
                Ask the rider pool
              </Button>
            ) : null}
            {me.canManage && d.riderId && ["picked_up", "arrived", "delivered", "failed"].includes(d.status) ? (
              <Button variant="outline" fullWidth={false} disabled={busy} loading={busy} onPress={() => void showTrail()}>
                Route taken
              </Button>
            ) : null}
            <Button variant="outline" fullWidth={false} style={styles.grow} onPress={() => void share()}>
              Share customer link
            </Button>
            {me.canDispatch && d.status === "failed" ? (
              <Button fullWidth={false} style={styles.grow} disabled={busy} onPress={() => void run(() => setDeliveryStatus(token, d.id, { status: "new" }))}>
                Try again
              </Button>
            ) : null}
            {me.canDispatch && ["new", "assigned", "failed"].includes(d.status) ? (
              <Button variant="ghost" fullWidth={false} disabled={busy} onPress={() => setReason("")}>
                Cancel delivery
              </Button>
            ) : null}
          </View>

          {d.run && d.run.state !== "done" ? (
            <View style={styles.stack}>
              <Text style={styles.text}>
                On a trip with {d.run.riderName}: {stopText(d.run.position, d.run.of).toLowerCase()}
              </Text>
              {me.canDispatch && d.run.state === "planned" ? (
                <Button variant="outline" fullWidth={false} disabled={busy} loading={busy} onPress={() => void takeOut()}>
                  Take off the trip
                </Button>
              ) : null}
            </View>
          ) : null}

          {me.canDispatch && offers.length > 0 ? (
            <View style={styles.stack}>
              <Text style={styles.heading}>Offers</Text>
              {offers.map((o) => (
                <Text key={o.id} style={styles.text}>
                  {o.riderName}: {o.outcome === "open" ? `${OFFER_OUTCOME_LABEL.open}, ${o.secondsLeft}s left` : OFFER_OUTCOME_LABEL[o.outcome]}
                  {o.reason ? ` (${o.reason})` : ""}
                </Text>
              ))}
              {d.status === "new" && offers.every((o) => o.outcome !== "open") ? (
                <Button fullWidth={false} disabled={busy} loading={busy} onPress={() => void offerAgain()}>
                  Offer again
                </Button>
              ) : null}
            </View>
          ) : null}

          {d.events && d.events.length > 0 ? (
            <View style={styles.stack}>
              <Text style={styles.heading}>What happened</Text>
              {d.events.map((e) => (
                <View key={e.id}>
                  <Text style={styles.text}>
                    {EVENT_LABEL[e.kind] ?? e.kind}
                    {e.actorName ? <Text style={styles.sub}> by {e.actorName}</Text> : null}
                  </Text>
                  <Text style={styles.sub}>{new Date(e.createdAt).toLocaleString()}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
      {askPool ? <RequestPoolSheet deliveryId={id} distanceM={d?.distanceM ?? null} onClose={() => setAskPool(false)} /> : null}
      {trail ? (
        <Sheet title="Route taken" onClose={() => setTrail(null)}>
          <Text style={styles.sub}>Opening this is recorded. Routes are kept {trail.keptDays} days after a delivery.</Text>
          {trail.points.length === 0 ? (
            <Text style={styles.text}>No route was shared for this delivery.</Text>
          ) : (
            <DeliveryMapView
              map={trail.map}
              line={trail.points}
              marks={trail.dropoff ? [{ id: "home", lat: trail.dropoff.lat, lng: trail.dropoff.lng, kind: "stop" }] : []}
              height={300}
            />
          )}
        </Sheet>
      ) : null}
      {move && d ? (
        <Sheet title={move.riderId ? "Why move this job?" : `Take it off ${d.riderName}?`} onClose={() => !busy && setMove(null)}>
          <Text style={styles.text}>{`It is with ${d.riderName} now. The reason is kept in the job's log.`}</Text>
          <InputField label="Reason" value={move.why} onChange={(why) => setMove({ ...move, why })} maxLength={200} />
          <Button
            loading={busy}
            disabled={busy || !move.why.trim()}
            onPress={() => {
              const m = move;
              setMove(null);
              void run(() => assignDelivery(token, d.id, m.riderId, m.why.trim()));
            }}
          >
            {move.riderId ? "Move it" : "Take it off"}
          </Button>
        </Sheet>
      ) : null}
      {reason !== null && d ? (
        <Sheet title="Cancel this delivery?" onClose={() => !busy && setReason(null)}>
          <InputField label="Why (optional)" value={reason} onChange={setReason} maxLength={200} />
          <Button
            variant="destructive"
            loading={busy}
            disabled={busy}
            onPress={() => {
              const why = reason;
              setReason(null);
              void run(() => setDeliveryStatus(token, d.id, { status: "cancelled", reason: why }));
            }}
          >
            Cancel delivery
          </Button>
        </Sheet>
      ) : null}
    </Sheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    body: { maxHeight: 520 },
    stack: { gap: spacing.md, paddingVertical: spacing.sm },
    place: { gap: 2, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    heading: { fontSize: typography.tiny, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: colors.mutedForeground },
    strong: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    text: { fontSize: typography.body, color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    link: { fontSize: typography.body, color: colors.primary, textDecorationLine: "underline" },
    note: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.muted, color: colors.foreground, fontSize: typography.small },
    danger: { color: colors.destructive, fontWeight: "700" },
    figures: { flexDirection: "row", gap: spacing.sm },
    figure: { flex: 1, alignItems: "center", padding: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.muted },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    grow: { flex: 1 },
  }),
);
