import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { getHouseRules, setHouseRules, type HouseRule } from "@/api/client";
import { ICON_LABEL, KIND_LABEL, RULE_ICONS, RULE_PACKS, filterTemplates, moveRule, newRule, rulesProblem, type RuleTemplate } from "@/domain/houseRules";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** The venue's house rules: players see the ones marked to show. Signs are designed and printed from the web app. */
export function HouseRulesSettings() {
  useThemeVersion();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [rules, setRules] = useState<HouseRule[] | null>(null);
  const [editing, setEditing] = useState<HouseRule | null>(null);
  const [templating, setTemplating] = useState(false);
  const [pack, setPack] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (!token) return;
    getHouseRules(token)
      .then((r) => setRules(r.rules))
      .catch((e) => appAlert("Could not load the rules", e instanceof Error ? e.message : undefined));
  }, [token]);

  if (!rules) return <Text style={styles.muted}>Loading...</Text>;

  const save = async (next: HouseRule[]) => {
    if (!token) return;
    try {
      setRules((await setHouseRules(token, next)).rules);
      setEditing(null);
    } catch (e) {
      appAlert("Could not save the rules", e instanceof Error ? e.message : undefined);
    }
  };
  const confirmRemove = (r: HouseRule) =>
    appAlert(`Delete "${r.text}"?`, "It leaves the game pages and the sign designer.", [
      { text: "Keep it", style: "cancel" },
      { text: "Delete rule", style: "destructive", onPress: () => void save(rules.filter((x) => x.id !== r.id)) },
    ]);

  if (templating) {
    const shown = filterTemplates(pack, query, rules);
    const chosen = shown.filter((t) => picked.includes(t.text));
    const addAll = (list: RuleTemplate[]) => {
      if (list.length === 0) return;
      void save([...rules, ...list.map(({ pack: _pack, ...r }) => ({ ...r, id: "" }))]).then(() => {
        setTemplating(false);
        setPicked([]);
      });
    };
    return (
      <View style={styles.stack}>
        <Text style={styles.heading}>Rule templates</Text>
        <Text style={styles.muted}>Ready-made rules. Add the ones you want, then edit them. Rules you already have are hidden.</Text>
        <View style={styles.chips}>
          {[{ id: "", label: "All" }, ...RULE_PACKS].map((p) => (
            <Pressable key={p.id || "all"} accessibilityRole="button" accessibilityState={{ selected: pack === p.id }} onPress={() => setPack(p.id)} style={[styles.chip, pack === p.id && styles.chipOn]}>
              <Text style={[styles.chipText, pack === p.id && styles.chipTextOn]}>{p.label}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput value={query} onChangeText={setQuery} placeholder="Search templates" placeholderTextColor={colors.mutedForeground} style={styles.input} accessibilityLabel="Search templates" />
        {shown.length === 0 ? (
          <Card>
            <Text style={styles.muted}>Nothing left here. You already have every template that matches.</Text>
          </Card>
        ) : (
          shown.map((t) => {
            const on = picked.includes(t.text);
            return (
              <Pressable key={t.text} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== t.text) : [...p, t.text]))}>
                <Card>
                  <View style={styles.row}>
                    <View style={styles.grow}>
                      <Text style={styles.title}>{t.text}</Text>
                      <Text style={styles.muted}>
                        {KIND_LABEL[t.kind]} · {ICON_LABEL[t.icon] ?? "No picture"}
                      </Text>
                    </View>
                    <Text style={styles.title}>{on ? "Selected" : "Tap"}</Text>
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
        <Button disabled={chosen.length === 0} onPress={() => addAll(chosen)}>
          {chosen.length > 0 ? `Add ${chosen.length} selected` : "Add selected"}
        </Button>
        <Button variant="outline" disabled={shown.length === 0} onPress={() => addAll(shown)}>
          Add all ({shown.length})
        </Button>
        <Button variant="ghost" onPress={() => setTemplating(false)}>
          Cancel
        </Button>
      </View>
    );
  }

  if (editing) {
    const set = (part: Partial<HouseRule>) => setEditing({ ...editing, ...part });
    const chip = (label: string, on: boolean, onPress: () => void) => (
      <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
        <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
      </Pressable>
    );
    const problem = rulesProblem([editing]);
    return (
      <View style={styles.stack}>
        <Text style={styles.heading}>{editing.id ? "Edit rule" : "Add a rule"}</Text>
        <View style={styles.field}>
          <Text style={styles.label}>Title</Text>
          <TextInput value={editing.text} onChangeText={(text) => set({ text })} maxLength={60} placeholder="No drinks on table" placeholderTextColor={colors.mutedForeground} style={styles.input} accessibilityLabel="Title" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Note (optional)</Text>
          <TextInput value={editing.detail} onChangeText={(detail) => set({ detail })} maxLength={200} style={styles.input} accessibilityLabel="Note" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Kind</Text>
          <View style={styles.chips}>{(Object.keys(KIND_LABEL) as HouseRule["kind"][]).map((k) => chip(KIND_LABEL[k], editing.kind === k, () => set({ kind: k })))}</View>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Picture (drawn on the printed sign)</Text>
          <View style={styles.chips}>{RULE_ICONS.map((i) => chip(ICON_LABEL[i], editing.icon === i, () => set({ icon: i })))}</View>
        </View>
        <View style={styles.row}>
          <Text style={[styles.title, styles.grow]}>Show to players on game pages</Text>
          <Switch value={editing.show} onValueChange={(show) => set({ show })} accessibilityLabel="Show to players" />
        </View>
        {problem ? <Text style={styles.muted}>{problem}</Text> : null}
        <Button
          disabled={Boolean(problem)}
          onPress={() => {
            const clean = { ...editing, text: editing.text.trim(), detail: editing.detail.trim() };
            void save(clean.id ? rules.map((x) => (x.id === clean.id ? clean : x)) : [...rules, clean]);
          }}
        >
          Save rule
        </Button>
        <Button variant="outline" onPress={() => setEditing(null)}>
          Cancel
        </Button>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <Text style={styles.muted}>
        House rules for your tables. Players see the ones marked to show on every game page. Design and print signs from the web app.
      </Text>
      <Button onPress={() => setEditing(newRule())}>Add a rule</Button>
      <Button variant="outline" onPress={() => setTemplating(true)}>
        Rule templates
      </Button>
      {rules.length === 0 ? (
        <Card>
          <Text style={styles.muted}>No rules yet. Add the ones you put on the wall, such as no drinks on the table.</Text>
        </Card>
      ) : (
        rules.map((r, i) => (
          <Card key={r.id}>
            <Text style={styles.title}>{r.text}</Text>
            <Text style={styles.muted}>
              {KIND_LABEL[r.kind]} · {ICON_LABEL[r.icon] ?? "No picture"} · {r.show ? "Shown to players" : "Hidden from players"}
            </Text>
            <View style={styles.chips}>
              <Button variant="outline" onPress={() => setEditing(r)}>Edit</Button>
              <Button variant="outline" disabled={i === 0} onPress={() => void save(moveRule(rules, i, -1))}>Up</Button>
              <Button variant="outline" disabled={i === rules.length - 1} onPress={() => void save(moveRule(rules, i, 1))}>Down</Button>
              <Button variant="ghost" onPress={() => confirmRemove(r)}>Delete</Button>
            </View>
          </Card>
        ))
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    field: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    heading: { fontSize: typography.body, color: colors.foreground, fontWeight: "700" },
    title: { fontSize: typography.body, color: colors.foreground, fontWeight: "700" },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.card, color: colors.foreground, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.body, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
