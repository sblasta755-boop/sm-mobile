import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Defs, Line, Polygon, RadialGradient, Stop, Text as SvgText } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { appAlert } from "@/components/Dialog";
import type { VersusCard } from "@/api/client";
import { bestOfLabel, roundName } from "@/domain/games";

// Its own fixed colours: the reveal looks the same in every theme, like the one on the wall screen.
const BLUE = "#38bdf8";
const ORANGE = "#fb923c";
const GOLD = "#fbbf24";

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

const SPARKS = Array.from({ length: 16 }, (_, i) => ({
  at: ((i * 37) % 100) / 100,
  drift: ((i * 53) % 70) - 35,
  lag: ((i * 29) % 20) / 20,
}));
const STREAKS = Array.from({ length: 12 }, (_, i) => ({
  top: `${(i * 41) % 100}%` as const,
  width: 60 + ((i * 47) % 140),
  lag: ((i * 31) % 20) / 20,
}));

/**
 * The full-screen "VS" reveal before a match. It runs for the time the server says is left; closing it hides it on
 * this phone only, while `onEnd` takes it down on every screen.
 */
export function VersusOverlay({
  card: incoming,
  onEnd,
}: {
  card: VersusCard | null | undefined;
  onEnd?: () => Promise<unknown>;
}) {
  const [closed, setClosed] = useState<string | null>(null);
  const id = incoming?.id;
  useEffect(() => {
    if (!incoming) return;
    const timer = setTimeout(() => setClosed(incoming.id), incoming.secondsLeft * 1000);
    return () => clearTimeout(timer);
    // Keyed on the reveal only: a refresh of the same one must not restart its clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!incoming || incoming.id === closed) return null;
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => setClosed(incoming.id)}
    >
      {/* Keyed so a replay plays the animation again from the start. */}
      <Reveal key={incoming.id} card={incoming} onClose={() => setClosed(incoming.id)} onEnd={onEnd} />
    </Modal>
  );
}

function Reveal({
  card,
  onClose,
  onEnd,
}: {
  card: VersusCard;
  onClose: () => void;
  onEnd?: () => Promise<unknown>;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tall = height >= width;
  const [ending, setEnding] = useState(false);

  const enter = useRef(new Animated.Value(0)).current; // the two sides sliding in
  const slam = useRef(new Animated.Value(0)).current; // VS landing
  const flash = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const beat = useRef(new Animated.Value(0)).current;
  const turn = useRef(new Animated.Value(0)).current;
  const flow = useRef(new Animated.Value(0)).current; // streaks and sparks

  useEffect(() => {
    let live = true;
    const running: Animated.CompositeAnimation[] = [];
    const run = (a: Animated.CompositeAnimation) => {
      running.push(a);
      a.start();
    };
    const to = (value: Animated.Value, toValue: number, duration: number, easing = Easing.linear) =>
      Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!live) return;
      if (still) {
        enter.setValue(1);
        slam.setValue(1);
        return;
      }
      run(to(enter, 1, 550, Easing.out(Easing.back(1.1))));
      run(Animated.sequence([Animated.delay(550), to(slam, 1, 350, Easing.in(Easing.quad))]));
      run(Animated.sequence([Animated.delay(900), to(flash, 1, 80), to(flash, 0, 350)]));
      run(
        Animated.sequence([
          Animated.delay(900),
          ...[10, -9, 7, -4, 0].map((x) => to(shake, x, 60)),
        ]),
      );
      run(Animated.loop(Animated.sequence([to(beat, 1, 700), to(beat, 0, 700)])));
      run(Animated.loop(to(turn, 1, 2400)));
      run(Animated.loop(to(flow, 1, 1700)));
    });
    return () => {
      live = false;
      running.forEach((a) => a.stop());
    };
  }, [enter, slam, flash, shake, beat, turn, flow]);

  const slide = (from: number) => ({
    transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [from * width, 0] }) }],
  });
  // A looping 0..1 offset by `lag`, so the pieces do not move together.
  const phase = (lag: number, output: [number, number]) =>
    flow.interpolate({
      inputRange: lag > 0 ? [0, 1 - lag, 1 - lag + 0.001, 1] : [0, 1],
      outputRange:
        lag > 0
          ? [output[0] + (output[1] - output[0]) * lag, output[1], output[0], output[0] + (output[1] - output[0]) * lag]
          : output,
    });
  // The slash in percent of the screen: across it when held upright, top to bottom when on its side.
  const slash = tall ? { x1: 0, y1: 56, x2: 100, y2: 44 } : { x1: 58, y1: 0, x2: 42, y2: 100 };
  const halfA = tall ? "0,0 100,0 100,44 0,56" : "0,0 58,0 42,100 0,100";
  const halfB = tall ? "0,56 100,44 100,100 0,100" : "58,0 100,0 100,100 42,100";

  const ring = Math.min(width * (tall ? 0.34 : 0.2), height * (tall ? 0.16 : 0.34));
  const mark = Math.min(width * (tall ? 0.52 : 0.3), height * (tall ? 0.24 : 0.5));
  const details = [
    card.format === "single_elim" ? roundName(card.round, card.rounds) : `Round ${card.round}`,
    card.tableName,
    card.bestOf > 1 ? bestOfLabel(card.bestOf) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const record = (which: "a" | "b") => {
    const f = card.form?.[which];
    if (!f) return "";
    return [
      f.titles > 0 && `${f.titles} ${f.titles === 1 ? "title" : "titles"}`,
      f.streak > 1 && `${f.streak} wins in a row`,
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const meetings = () => {
    if (!card.form) return "";
    const { a, b } = card.form.meetings;
    if (!a && !b) return "First meeting";
    if (a === b) return `Meetings level at ${a}-${b}`;
    return `${a > b ? card.a.name : card.b.name} leads ${Math.max(a, b)}-${Math.min(a, b)}`;
  };

  const half = (points: string, gradient: string, inner: string, outer: string, cx: number, cy: number) => (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id={gradient} cx={cx} cy={cy} r={75} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={inner} />
          <Stop offset="1" stopColor={outer} />
        </RadialGradient>
      </Defs>
      <Polygon points={points} fill={`url(#${gradient})`} />
    </Svg>
  );

  const player = (which: "a" | "b") => {
    const p = card[which];
    const neon = which === "a" ? BLUE : ORANGE;
    const first = which === "a";
    const place = tall
      ? { left: 16, right: 16, top: first ? "11%" : "57%", height: "33%" }
      : { top: 0, bottom: 0, width: "40%", [first ? "left" : "right"]: "2%" };
    return (
      <Animated.View style={[styles.player, place as object, slide(first ? -1 : 1)]}>
        <View style={{ width: ring, height: ring, alignItems: "center", justifyContent: "center" }}>
          <View style={[styles.glow, { borderRadius: ring, backgroundColor: neon }]} />
          <View style={[styles.ring, { borderRadius: ring, borderColor: neon, shadowColor: neon }]}>
            <Text style={[styles.initials, { fontSize: ring * 0.36, textShadowColor: neon }]}>
              {initials(p.name)}
            </Text>
          </View>
          <Animated.View
            style={[
              styles.arc,
              {
                borderRadius: ring,
                borderBottomColor: neon,
                transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }],
              },
            ]}
          />
        </View>
        <View style={[styles.plate, { borderColor: neon }]}>
          <Text style={styles.name} numberOfLines={2} adjustsFontSizeToFit>
            {p.name}
          </Text>
          {!!p.username && <Text style={styles.user}>@{p.username}</Text>}
          {card.bestOf > 1 && <Text style={styles.score}>{first ? card.aScore : card.bScore}</Text>}
          {!!record(which) && <Text style={styles.record}>{record(which)}</Text>}
        </View>
      </Animated.View>
    );
  };

  return (
    <Animated.View style={[styles.root, { transform: [{ translateX: shake }] }]} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, slide(-1)]}>
        {half(halfA, "a", "#1d4ed8", "#050a2e", tall ? 50 : 25, tall ? 25 : 50)}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, slide(1)]}>
        {half(halfB, "b", "#dc2626", "#2b040c", tall ? 50 : 75, tall ? 75 : 50)}
      </Animated.View>

      {STREAKS.map((s, i) => (
        <Animated.View
          key={i}
          style={[
            styles.streak,
            { top: s.top, width: s.width, transform: [{ translateX: phase(s.lag, [-s.width, width]) }] },
          ]}
        />
      ))}

      <Animated.View style={[StyleSheet.absoluteFill, { opacity: enter }]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Line {...slash} stroke="#a78bfa" strokeOpacity={0.45} strokeWidth={20} vectorEffect="non-scaling-stroke" />
          <Line {...slash} stroke="#fff" strokeWidth={4} vectorEffect="non-scaling-stroke" />
        </Svg>
      </Animated.View>

      {SPARKS.map((s, i) => (
        <Animated.View
          key={i}
          style={[
            styles.spark,
            {
              left: tall ? s.at * width : (0.58 - 0.16 * s.at) * width + s.drift,
              top: tall ? (0.56 - 0.12 * s.at) * height + s.drift : s.at * height,
              opacity: phase(s.lag, [1, 0]),
              transform: [{ translateY: phase(s.lag, [0, -28]) }],
            },
          ]}
        />
      ))}

      <View style={[styles.head, { top: insets.top + 12 }]}>
        <Text style={styles.game} numberOfLines={2}>
          {card.gameName}
        </Text>
        <Text style={styles.details}>{details}</Text>
        {!!card.form && <Text style={styles.meetings}>{meetings()}</Text>}
      </View>

      {player("a")}
      {player("b")}

      <View style={styles.centre} pointerEvents="none">
        <Animated.View
          style={{
            opacity: slam,
            transform: [
              { scale: slam.interpolate({ inputRange: [0, 1], outputRange: [4, 1] }) },
              { scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
            ],
          }}
        >
          <Svg width={mark * 1.6} height={mark} viewBox="0 0 160 100">
            {/* The wide faint stroke is the glow; the second is the gold outline. */}
            {[
              { stroke: "#f59e0b", strokeWidth: 14, strokeOpacity: 0.35 },
              { stroke: GOLD, strokeWidth: 5, strokeOpacity: 1 },
            ].map((s, i) => (
              <SvgText
                key={i}
                x="78"
                y="82"
                textAnchor="middle"
                fontSize="88"
                fontWeight="900"
                fontStyle="italic"
                fill="#0b0f2a"
                {...s}
              >
                VS
              </SvgText>
            ))}
          </Svg>
        </Animated.View>
      </View>

      <Animated.View style={[StyleSheet.absoluteFill, styles.flash, { opacity: flash }]} pointerEvents="none" />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onClose}
        style={[styles.button, styles.close, { top: insets.top + 8 }]}
      >
        <Ionicons name="close" size={22} color="#fff" />
      </Pressable>
      {onEnd && (
        <Pressable
          accessibilityRole="button"
          disabled={ending}
          onPress={async () => {
            setEnding(true);
            try {
              await onEnd();
            } catch (e) {
              onClose();
              appAlert("Could not end it", e instanceof Error ? e.message : undefined);
            } finally {
              setEnding(false);
            }
          }}
          style={[styles.button, styles.end, { bottom: insets.bottom + 16 }]}
        >
          {ending && <ActivityIndicator size="small" color="#fff" />}
          <Text style={styles.endText}>End on all screens</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#070a1c", overflow: "hidden" },
  streak: { position: "absolute", left: 0, height: 2, backgroundColor: "rgba(255,255,255,0.16)" },
  spark: {
    position: "absolute",
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#fff",
    shadowColor: "#c4b5fd",
    shadowOpacity: 1,
    shadowRadius: 6,
  },
  head: { position: "absolute", left: 56, right: 56, alignItems: "center", gap: 2 },
  game: { color: "#fff", fontSize: 20, fontWeight: "800", textTransform: "uppercase", textAlign: "center" },
  details: { color: "#fde68a", fontSize: 12, letterSpacing: 1.5, textTransform: "uppercase", textAlign: "center" },
  player: { position: "absolute", alignItems: "center", justifyContent: "center", gap: 14 },
  glow: { position: "absolute", top: -10, bottom: -10, left: -10, right: -10, opacity: 0.22 },
  ring: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 4,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
  },
  arc: {
    position: "absolute",
    top: -14,
    bottom: -14,
    left: -14,
    right: -14,
    borderWidth: 2,
    borderColor: "transparent",
    borderTopColor: "#fff",
  },
  initials: { color: "#fff", fontWeight: "900", fontStyle: "italic", textShadowRadius: 12 },
  plate: {
    alignSelf: "stretch",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderTopWidth: 2,
    borderBottomWidth: 2,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  name: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "900",
    fontStyle: "italic",
    textTransform: "uppercase",
    textAlign: "center",
  },
  user: { color: "rgba(255,255,255,0.7)", fontSize: 12 },
  score: { color: "#fde68a", fontSize: 30, fontWeight: "900" },
  record: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontWeight: "700", textAlign: "center" },
  meetings: { color: "#fde68a", fontSize: 13, fontWeight: "700", textAlign: "center" },
  centre: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  flash: { backgroundColor: "#fff" },
  button: {
    position: "absolute",
    backgroundColor: "rgba(0,0,0,0.6)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.4)",
    borderRadius: 999,
  },
  close: { right: 12, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  end: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, paddingVertical: 12 },
  endText: { color: "#fff", fontWeight: "600" },
});
