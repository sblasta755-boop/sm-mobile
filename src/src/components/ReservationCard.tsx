import { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { GuestHistoryPanel } from "@/components/ReservationExtras";
import {
  ACTION_LABEL,
  actionsFor,
  bookingDayText,
  peopleText,
  PREORDER_ACTION_LABEL,
  PREORDER_STATE,
  preorderActionsFor,
  RESERVATION_STATUS,
  VENUE_NEEDS,
  venueMoney,
  type PreorderAction,
  type Reservation,
  type ReservationAction,
  type ReservationStatus,
} from "@/domain/reservations";
import { money } from "@/features/tableHistory";
import { colors, radius, spacing, status, typography, themedStyles, useThemeVersion, type StatusTone } from "@/theme";

/** The rail down the side of the card and its pill. */
const TONE: Record<ReservationStatus, StatusTone> = {
  requested: "warning",
  quoted: "info",
  confirmed: "info",
  arrived: "success",
  completed: "muted",
  declined: "destructive",
  cancelled: "muted",
  no_show: "destructive",
  expired: "muted",
};

const ENDED: ReservationStatus[] = ["completed", "cancelled", "declined", "no_show", "expired"];

type Glyph = keyof typeof Ionicons.glyphMap;

/** One booking. The web app's version is ReservationCard.tsx. */
export function ReservationCard({
  booking: b,
  token,
  manager,
  busy,
  showDate,
  onAction,
  onFood,
  onDeposit,
  onQuote,
  onMove,
  onErase,
}: {
  booking: Reservation;
  token: string | null | undefined;
  manager: boolean;
  /** "<booking id>:<what>" while the server is working; everything locks. */
  busy: string;
  showDate: boolean;
  onAction: (action: ReservationAction) => void;
  onFood: (action: PreorderAction, method?: string) => void;
  onDeposit: (method: string) => void;
  onQuote: () => void;
  onMove: () => void;
  onErase: () => void;
}) {
  useThemeVersion();
  // Which payment is being recorded, so its ways of paying are showing.
  const [paying, setPaying] = useState<"" | "food" | "deposit">("");
  const [history, setHistory] = useState(false);
  const [more, setMore] = useState(false);

  const actions = actionsFor(b).filter(
    (a) => b.kind !== "venue" || manager || !["approve", "decline"].includes(a),
  );
  // The next step is a button; the rarer, undoing ones sit under "more".
  const main = actions.filter((a) => a !== "cancel" && a !== "no_show");
  const canMove = b.kind === "table" && actions.length > 0;
  const canHistory = b.kind === "table" && !b.erased && !!token;
  const canErase = manager && !b.erased && ENDED.includes(b.status);
  const hasMore = canMove || canHistory || canErase || main.length < actions.length;
  const tone = status[TONE[b.status]];
  const notes = [b.occasion, b.notes].filter(Boolean).join(". ");
  const extra = [
    b.status === "confirmed" && b.reconfirmed && "Guest reconfirmed",
    b.status === "confirmed" && !b.reconfirmed && b.reminded && "Reminded, not reconfirmed",
    b.via && `Booked through ${b.via}'s link`,
  ].filter(Boolean);

  const meta = (icon: Glyph, text: string) => (
    <View style={styles.meta}>
      <Ionicons name={icon} size={14} color={colors.mutedForeground} />
      <Text style={styles.muted}>{text}</Text>
    </View>
  );

  const venueBlock =
    b.kind === "venue" ? (
      <View style={styles.food}>
        <Text style={styles.name}>
          {b.spaceName}, {b.time} to {b.endTime}
        </Text>
        {b.needs.length ? (
          <Text style={styles.muted}>Needs: {b.needs.map((n) => VENUE_NEEDS[n].toLowerCase()).join(", ")}</Text>
        ) : null}
        {b.email ? <Text style={styles.muted}>{b.email}</Text> : null}
        {b.unverified ? <Text style={styles.muted}>Email not confirmed yet</Text> : null}
        {b.quote ? (
          <Text style={styles.muted}>Quoted: {venueMoney(b.quote, (n) => money(n)).join(" · ") || "no charge"}</Text>
        ) : null}
        {b.depositPaid ? <Text style={styles.body}>Deposit paid ({b.depositPaid.toUpperCase()})</Text> : null}
        {manager && (
          <View style={styles.actions}>
            {(b.status === "requested" || b.status === "quoted") && (
              <Button
                fullWidth={false}
                variant="outline"
                disabled={!!busy}
                onPress={onQuote}
              >
                {b.quote ? "Change quote" : "Send quote"}
              </Button>
            )}
            {!b.depositPaid &&
              ["quoted", "confirmed", "arrived", "completed"].includes(b.status) &&
              (paying === "deposit" ? (
                (["eft", "card", "cash"] as const).map((method) => (
                  <Button
                    key={method}
                    fullWidth={false}
                    disabled={!!busy}
                    loading={busy === `${b.id}:deposit:${method}`}
                    onPress={() => onDeposit(method)}
                  >
                    {method === "eft" ? "Paid by EFT" : method === "card" ? "Paid by card" : "Paid in cash"}
                  </Button>
                ))
              ) : (
                <Button fullWidth={false} variant="outline" disabled={!!busy} onPress={() => setPaying("deposit")}>
                  Record deposit
                </Button>
              ))}
          </View>
        )}
      </View>
    ) : null;

  const foodBlock =
    b.preorder ? (
      <View style={styles.food}>
        <Text style={styles.name}>Food {money(b.preorder.totalCents)}</Text>
        <Text style={styles.muted}>{PREORDER_STATE[b.preorder.state]}</Text>
        {b.preorder.lines.map((l, i) => (
          <Text key={i} style={styles.body}>
            {l.quantity} x {l.name}
            {l.options.length || l.note ? ` (${[...l.options, l.note].filter(Boolean).join(", ")})` : ""}
          </Text>
        ))}
        {preorderActionsFor(b).length > 0 && (
          <View style={styles.actions}>
            {preorderActionsFor(b).map((action) =>
              action === "paid" && paying === "food" ? (
                (["cash", "card", "eft"] as const).map((method) => (
                  <Button
                    key={method}
                    fullWidth={false}
                    disabled={!!busy}
                    loading={busy === `${b.id}:food:paid:${method}`}
                    onPress={() => onFood("paid", method)}
                  >
                    {method === "eft" ? "Paid by EFT" : method === "card" ? "Paid by card" : "Paid in cash"}
                  </Button>
                ))
              ) : (
                <Button
                  key={action}
                  fullWidth={false}
                  variant={action === "approve" ? "primary" : "outline"}
                  disabled={!!busy}
                  loading={busy === `${b.id}:food:${action}:cash`}
                  onPress={() => (action === "paid" ? setPaying("food") : onFood(action))}
                >
                  {PREORDER_ACTION_LABEL[action]}
                </Button>
              ),
            )}
          </View>
        )}
      </View>
    ) : null;

  return (
    <Card padded={false}>
      <View style={[styles.rail, { backgroundColor: tone.fg }]} />
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.timeBlock}>
            <Text style={styles.time}>{b.time}</Text>
            {b.endTime ? <Text style={styles.muted}>to {b.endTime}</Text> : null}
          </View>
          <View style={styles.grow} />
          <Text style={[styles.pill, { color: tone.fg, backgroundColor: tone.bg }]}>
            {RESERVATION_STATUS[b.status]}
          </Text>
        </View>
        <Text style={styles.title} numberOfLines={1}>
          {b.name}
        </Text>
        {showDate ? <Text style={styles.muted}>{bookingDayText(b.date)}</Text> : null}
        <View style={styles.metaRow}>
          {meta("people-outline", peopleText(b.party))}
          {b.kind === "table" && b.tables.length
            ? meta("restaurant-outline", b.tables.map((t) => t.name).join(", "))
            : null}
          {b.phone ? (
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`tel:${b.phone}`)}>
              {meta("call-outline", b.phone)}
            </Pressable>
          ) : null}
          {meta("pricetag-outline", b.reference)}
        </View>
        {b.lateMinutes > 0 && b.status === "confirmed" ? (
          <Text style={styles.late}>Running {b.lateMinutes} minutes late</Text>
        ) : null}
        {extra.length ? <Text style={styles.muted}>{extra.join(" · ")}</Text> : null}
        {notes ? <Text style={styles.notes}>{notes}</Text> : null}
        {venueBlock}
        {foodBlock}
        {history && token ? <GuestHistoryPanel token={token} id={b.id} /> : null}
        {(main.length > 0 || hasMore) && (
          <View style={styles.actions}>
            {main.map((action) => {
              const late = action === "arrive" && b.status === "no_show";
              return (
                <Button
                  key={action}
                  fullWidth={false}
                  style={styles.main}
                  variant={!late && ["arrive", "approve", "complete"].includes(action) ? "primary" : "outline"}
                  disabled={!!busy}
                  loading={busy === `${b.id}:${action}`}
                  onPress={() => onAction(action)}
                >
                  {late ? "Arrived late" : ACTION_LABEL[action]}
                </Button>
              );
            })}
            {main.length === 0 ? <View style={styles.grow} /> : null}
            {hasMore && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`More for ${b.name}`}
                accessibilityState={{ expanded: more }}
                onPress={() => setMore((v) => !v)}
                style={styles.more}
              >
                <Ionicons name={more ? "chevron-up" : "ellipsis-horizontal"} size={20} color={colors.foreground} />
              </Pressable>
            )}
          </View>
        )}
        {more && (
          <View style={styles.menu}>
            {canMove && (
              <Button variant="ghost" disabled={!!busy} onPress={onMove}>
                Change table
              </Button>
            )}
            {canHistory && (
              <Button variant="ghost" onPress={() => setHistory((v) => !v)}>
                {history ? "Hide guest history" : "Guest history"}
              </Button>
            )}
            {actions.includes("no_show") && (
              <Button variant="ghost" disabled={!!busy} onPress={() => onAction("no_show")}>
                {ACTION_LABEL.no_show}
              </Button>
            )}
            {actions.includes("cancel") && (
              <Button variant="destructive" disabled={!!busy} onPress={() => onAction("cancel")}>
                {ACTION_LABEL.cancel}
              </Button>
            )}
            {canErase && (
              <Button variant="destructive" disabled={!!busy} onPress={onErase}>
                Erase guest details
              </Button>
            )}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rail: { position: "absolute", top: 0, bottom: 0, left: 0, width: 4 },
    card: { gap: spacing.sm, padding: spacing.md, paddingLeft: spacing.md + 4 },
    header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    time: { fontSize: typography.title, fontWeight: "700", color: colors.foreground },
    pill: {
      fontSize: typography.tiny,
      fontWeight: "700",
      borderRadius: radius.round,
      paddingHorizontal: 10,
      paddingVertical: 4,
      overflow: "hidden",
    },
    title: { fontSize: typography.body + 2, fontWeight: "700", color: colors.foreground },
    metaRow: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: spacing.xs },
    meta: { flexDirection: "row", alignItems: "center", gap: 4 },
    late: { fontSize: typography.small, fontWeight: "600", color: colors.warningForeground },
    notes: {
      fontSize: typography.small,
      color: colors.foreground,
      backgroundColor: colors.muted,
      borderRadius: radius.md,
      padding: spacing.sm,
      overflow: "hidden",
    },
    main: { flexGrow: 1 },
    timeBlock: {
      alignItems: "center",
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.lg,
      backgroundColor: colors.muted,
    },
    more: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
    },
    menu: { gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm },
    actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
    food: {
      gap: spacing.xs,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.sm,
    },
    name: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    body: { fontSize: typography.small, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
