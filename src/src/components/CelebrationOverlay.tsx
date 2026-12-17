import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, StyleSheet, Text, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CelebrationCard } from "@/api/client";
import { roundName } from "@/domain/games";

// Fixed colours, matching the wall screen whatever the theme.
const COLOURS = ["#fbbf24", "#38bdf8", "#fb7185", "#a78bfa", "#34d399", "#ffffff"];
const CONFETTI = Array.from({ length: 40 }, (_, i) => ({
  left: `${(i * 37) % 100}%` as const,
  colour: COLOURS[i % COLOURS.length],
  lag: ((i * 29) % 40) / 40,
}));

/** The champion takeover, or the short "advances" flash after a match. Tap to close it on this phone. */
export function CelebrationOverlay({ card }: { card: CelebrationCard | null | undefined }) {
  const [closed, setClosed] = useState<string | null>(null);
  const id = card?.id;
  useEffect(() => {
    if (!card) return;
    const timer = setTimeout(() => setClosed(card.id), card.secondsLeft * 1000);
    return () => clearTimeout(timer);
    // Keyed on the card only: a refresh of the same one must not restart its clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!card || card.id === closed) return null;
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => setClosed(card.id)}
    >
      <Party key={card.id} card={card} onClose={() => setClosed(card.id)} />
    </Modal>
  );
}

function Party({ card, onClose }: { card: CelebrationCard; onClose: () => void }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const champion = card.kind === "champion";
  const pop = useRef(new Animated.Value(0)).current;
  const fall = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(false);

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!live) return;
      setStill(reduce);
      if (reduce) return pop.setValue(1);
      Animated.timing(pop, { toValue: 1, duration: 600, easing: Easing.out(Easing.back(1.8)), useNativeDriver: true }).start();
      loop = Animated.loop(Animated.timing(fall, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: true }));
      loop.start();
    });
    return () => {
      live = false;
      loop?.stop();
    };
  }, [pop, fall]);

  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const next =
    card.format === "single_elim" && card.round < card.rounds
      ? `through to the ${roundName(card.round + 1, card.rounds).toLowerCase()}`
      : "wins the match";

  if (!champion)
    return (
      <Pressable style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]} onPress={onClose} accessibilityLabel="Close">
        <Animated.View style={[styles.advance, { opacity: pop, transform: [{ scale }] }]}>
          <Ionicons name="trophy" size={32} color="#fbbf24" />
          <Animated.View style={styles.shrink}>
            <Text style={styles.advanceName}>{card.name}</Text>
            <Text style={styles.advanceNext}>{next}</Text>
          </Animated.View>
        </Animated.View>
      </Pressable>
    );

  return (
    <Pressable style={styles.root} onPress={onClose} accessibilityLabel="Close">
      {!still &&
        CONFETTI.map((c, i) => {
          // Each piece starts part-way down, so they do not fall in one line.
          const from = -20 - c.lag * height;
          return (
            <Animated.View
              key={i}
              style={[
                styles.confetti,
                {
                  left: c.left,
                  backgroundColor: c.colour,
                  transform: [
                    { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [from, from + height * 2] }) },
                    { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${540 + i * 20}deg`] }) },
                  ],
                },
              ]}
            />
          );
        })}
      <Animated.View style={[styles.body, { opacity: pop, transform: [{ scale }] }]}>
        <Ionicons name="trophy" size={120} color="#fbbf24" />
        <Text style={styles.kicker}>Champion</Text>
        <Text style={styles.name} numberOfLines={3} adjustsFontSizeToFit>
          {card.name}
        </Text>
        {!!card.username && <Text style={styles.user}>@{card.username}</Text>}
        <Text style={styles.game}>{card.gameName}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#120a33", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  confetti: { position: "absolute", top: 0, width: 7, height: 13 },
  body: { alignItems: "center", paddingHorizontal: 24, gap: 6 },
  kicker: { color: "#fde68a", fontSize: 18, letterSpacing: 8, textTransform: "uppercase" },
  name: { color: "#fff", fontSize: 46, fontWeight: "900", fontStyle: "italic", textTransform: "uppercase", textAlign: "center" },
  user: { color: "rgba(255,255,255,0.7)", fontSize: 14 },
  game: { color: "#fff", fontSize: 18, fontWeight: "700", marginTop: 12, textAlign: "center" },
  bottom: { flex: 1, justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 16 },
  advance: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "#fbbf24",
    backgroundColor: "#120a33",
  },
  shrink: { flexShrink: 1 },
  advanceName: { color: "#fff", fontSize: 20, fontWeight: "800", textTransform: "uppercase" },
  advanceNext: { color: "#fde68a", fontSize: 14 },
});
