import { useState, type ReactNode } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { colors, radius, spacing, themedStyles, typography } from "@/theme";

/** More rows than this and a list gets a search box (the same number as the web app). */
export const SEARCH_FROM = 6;

/**
 * A search box above a list that can grow long. Wrap the list's own scrolling box, so the search stays put while
 * the rows scroll. Selections live with the caller and survive filtering. The web app has the same component
 * (smart-property-operations/src/src/components/smartclean/SearchableList.tsx).
 */
export function SearchableList<T>({
  items,
  fields,
  label,
  children,
}: {
  items: T[];
  /** The text a row is found by. */
  fields: (item: T) => (string | null | undefined)[];
  /** What is being searched, e.g. "Search sites". */
  label: string;
  children: (shown: T[]) => ReactNode;
}) {
  const [query, setQuery] = useState("");
  const searchable = items.length > SEARCH_FROM;
  const shown = searchable ? fuzzyFilter(items, query, fields) : items;

  return (
    <View style={styles.wrap}>
      {searchable ? (
        <View style={styles.box}>
          <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
          <TextInput
            style={styles.input}
            accessibilityLabel={label}
            placeholder={label}
            placeholderTextColor={colors.mutedForeground}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
      ) : null}
      {searchable && shown.length === 0 ? <Text style={styles.empty}>Nothing matches &quot;{query.trim()}&quot;.</Text> : null}
      {children(shown)}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: spacing.sm },
    box: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.input,
      backgroundColor: colors.background,
    },
    input: { flex: 1, fontSize: typography.body, color: colors.foreground, paddingVertical: spacing.sm },
    empty: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center", padding: spacing.sm },
  }),
);
