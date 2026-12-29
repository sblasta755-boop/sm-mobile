import { useEffect, useState } from "react";
import { Text } from "react-native";
import { getReservationCalendar } from "@/api/client";
import { CalendarFrame, CalendarLegend, MonthTiles } from "@/components/MonthCalendar";
import { monthDays, monthTitle, parseDayKey } from "@/domain/calendarGrid";
import { peopleText, venueToday, type ReservationCalendar } from "@/domain/reservations";
import { colors, typography } from "@/theme";

const monthOf = (day: string) => {
  const d = parseDayKey(day);
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

const count = (n: number) => `${n} ${n === 1 ? "booking" : "bookings"}`;

/** A month at a glance. The web app's version is CalendarView.tsx. */
export function ReservationCalendarView({
  token,
  siteId,
  day,
  onDay,
  version,
}: {
  token: string;
  siteId: string;
  day: string;
  onDay: (day: string) => void;
  /** Changes when a booking was acted on, so the counts are read again. */
  version: unknown;
}) {
  const [month, setMonth] = useState(() => monthOf(day));
  const [data, setData] = useState<ReservationCalendar | null>(null);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    const shown = monthDays(month, 1);
    let live = true;
    getReservationCalendar(token, siteId, shown[0], shown[shown.length - 1])
      .then((d) => {
        if (!live) return;
        setData(d);
        setFailed("");
      })
      .catch((e) => live && setFailed(e instanceof Error ? e.message : "Could not load the month"));
    return () => {
      live = false;
    };
  }, [token, siteId, month, version]);

  const byDay = new Map(data?.days.map((d) => [d.date, d]));
  const closed = new Set(data?.closed);
  const busiest = Math.max(1, ...(data?.days.map((d) => d.covers) ?? []));
  const inMonth = data?.days.filter((d) => parseDayKey(d.date).getMonth() === month.getMonth()) ?? [];
  const turn = (by: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));

  return (
    <CalendarFrame
      id="reservations-month"
      title={monthTitle(month)}
      caption={
        data
          ? `${count(inMonth.reduce((n, d) => n + d.bookings, 0))}, ${peopleText(
              inMonth.reduce((n, d) => n + d.covers, 0),
            )}`
          : "Loading..."
      }
      onPrev={() => turn(-1)}
      onNext={() => turn(1)}
      onToday={() => {
        setMonth(monthOf(venueToday()));
        onDay(venueToday());
      }}
    >
      {failed ? <Text style={{ color: colors.destructive, fontSize: typography.small }}>{failed}</Text> : null}
      <MonthTiles
        month={month}
        today={venueToday()}
        selected={day}
        onSelect={(chosen) => {
          setMonth(monthOf(chosen));
          onDay(chosen);
        }}
        tile={(key) => {
          const d = byDay.get(key);
          return {
            intensity: d ? Math.max(0.15, d.covers / busiest) : 0,
            badge: d?.bookings,
            dashed: !!d?.waiting,
            tone: closed.has(key) ? "muted" : undefined,
            label: [
              parseDayKey(key).toLocaleDateString("en-GB", { day: "numeric", month: "long" }),
              d ? `${count(d.bookings)}, ${peopleText(d.covers)}` : "no bookings",
              d?.waiting ? `${d.waiting} waiting for approval` : "",
              closed.has(key) ? "closed to online booking" : "",
            ]
              .filter(Boolean)
              .join(", "),
          };
        }}
      />
      <CalendarLegend items={[{ label: "Busier days are darker", color: colors.primary }]} />
    </CalendarFrame>
  );
}
