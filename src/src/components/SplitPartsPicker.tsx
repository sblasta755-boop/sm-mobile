import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { SplitAskPanel } from "@/components/SplitAskPanel";
import { NONE_FREE_MESSAGE, askPartLabel, noPartFree, partRowLabel, type SplitPart } from "@/features/splitRequests";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/**
 * A waiter scanned a table that is split into parts and serves none of them (or several): choose. A part you serve
 * opens; a part someone else serves can be asked for while nobody is using it, and accepting moves it to you. The web app
 * has the same list (smart-property-operations/src/src/components/smartclean/tables/SplitPartsPicker.tsx): keep the
 * wording and order in step.
 */
export function SplitPartsPicker({
  token,
  value,
  parts,
  onOpen,
}: {
  token: string;
  /** The scanned table code. */
  value: string;
  parts: SplitPart[];
  /** A part's session id: one you serve, or the one you were given. */
  onOpen: (sessionId: string) => void;
}) {
  useThemeVersion();
  return (
    <View style={styles.list} accessibilityLabel="Parts of this table">
      {parts.map((part) => (
        <View key={part.sessionId} style={styles.row}>
          <View style={styles.head}>
            <Text style={styles.label}>{partRowLabel(part)}</Text>
            {part.mine ? (
              <Button onPress={() => onOpen(part.sessionId)} style={{ minWidth: 96 }}>
                Open
              </Button>
            ) : null}
          </View>
          {!part.mine && !part.requestable ? <Text style={styles.full}>In use</Text> : null}
          {!part.mine && part.requestable ? (
            <SplitAskPanel
              token={token}
              value={value}
              section={part.label}
              servedBy={part.servedByName}
              askLabel={askPartLabel(part)}
              onAccepted={onOpen}
            />
          ) : null}
        </View>
      ))}
      {noPartFree(parts) ? <Text style={styles.full}>{NONE_FREE_MESSAGE}</Text> : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    list: { gap: spacing.sm },
    row: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
    head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
    label: { flex: 1, fontSize: typography.small, fontWeight: "700", color: colors.foreground },
    full: { fontSize: typography.tiny, color: colors.mutedForeground },
  }),
);
