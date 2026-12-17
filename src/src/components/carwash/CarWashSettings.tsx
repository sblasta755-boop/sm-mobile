import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { SearchableList } from "@/components/SearchableList";
import { ChoiceField, IconButton, Row, useLabelAccess } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import {
  applyCarWashTemplates,
  deleteCarWashBay,
  deleteCarWashPackage,
  getCarWashMe,
  getCarWashRoles,
  listCarWashBays,
  listCarWashPackages,
  listCarWashTemplates,
  saveCarWashBay,
  saveCarWashPackage,
  updateCarWashConfig,
  updateCarWashRoles,
} from "@/api/client";
import {
  WASH_KIND_LABEL,
  randsToCents,
  type WashKind,
  type CarWashBay,
  type CarWashConfig,
  type CarWashPackage,
  type CarWashPackageInput,
  type CarWashTemplate,
  type CarWashRoles,
  type PayMethod,
} from "@/domain/carWash";
import { formatMoney } from "@/domain/payment";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const ALL = "__all";
const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");
const METHODS: { key: PayMethod; label: string }[] = [
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
  { key: "eft", label: "EFT" },
];

/** The car wash's own configuration: roles, bays, the wash menu and the rules. Managers only. Shown as the
 * Settings tab of the Car wash screen. */
export function CarWashSettingsPanel() {
  useThemeVersion();
  const { token, sites, tenantWide } = useLabelAccess();
  const [config, setConfig] = useState<CarWashConfig | null>(null);
  const [canChooseRoles, setCanChooseRoles] = useState(false);
  const [open, setOpen] = useState<(typeof SECTIONS)[number]["key"] | null>(null);

  useEffect(() => {
    if (!token) return;
    getCarWashMe(token)
      .then((me) => {
        setConfig(me.config);
        setCanChooseRoles(me.canChooseRoles);
      })
      .catch((e) => fail("Could not load car wash settings", e));
  }, [token]);

  if (!token || !config) return <ActivityIndicator color={colors.primary} />;
  const sections = SECTIONS.filter((section) => section.key !== "roles" || canChooseRoles);
  if (!open) {
    return (
      <View style={styles.stack}>
        {sections.map((section) => (
          <Pressable key={section.key} accessibilityRole="button" onPress={() => setOpen(section.key)} style={styles.menuRow}>
            <View style={styles.menuIcon}>
              <Ionicons name={section.icon} size={22} color={colors.primary} />
            </View>
            <View style={styles.grow}>
              <Text style={styles.cardTitle}>{section.title}</Text>
              <Text style={styles.muted}>{section.blurb}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
          </Pressable>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.stack}>
      <Pressable accessibilityRole="button" onPress={() => setOpen(null)} style={styles.back}>
        <Ionicons name="chevron-back" size={16} color={colors.primary} />
        <Text style={styles.backText}>All settings</Text>
      </Pressable>
      {open === "roles" ? <RolesCard token={token} /> : null}
      {open === "bays" ? <BaysCard token={token} sites={sites} /> : null}
      {open === "menu" ? <PackagesCard token={token} sites={sites} tenantWide={tenantWide} /> : null}
      {open === "arrivals" || open === "payments" || open === "ratings" ? (
        <ConfigCard key={open} part={open} token={token} config={config} onSaved={setConfig} />
      ) : null}
    </View>
  );
}

const SECTIONS = [
  { key: "roles", icon: "people-outline", title: "Roles", blurb: "Who runs the car wash" },
  { key: "bays", icon: "qr-code-outline", title: "Bays and lanes", blurb: "Where cars are washed" },
  { key: "menu", icon: "layers-outline", title: "Menu", blurb: "Washes, extras and prices" },
  { key: "arrivals", icon: "car-outline", title: "Arrivals", blurb: "Plate and damage rules" },
  { key: "payments", icon: "card-outline", title: "Payments", blurb: "Methods and drive-offs" },
  { key: "ratings", icon: "star-outline", title: "Ratings", blurb: "Feedback and offers" },
] as const;

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  useThemeVersion();
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {hint ? <Text style={styles.muted}>{hint}</Text> : null}
      {children}
    </View>
  );
}

function RolesCard({ token }: { token: string }) {
  const [data, setData] = useState<CarWashRoles | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  useEffect(() => {
    getCarWashRoles(token)
      .then((r) => {
        setData(r);
        setChosen(r.roles.filter((x) => x.on).map((x) => x.key));
      })
      .catch((e) => fail("Could not load roles", e));
  }, [token]);
  if (!data) return null;
  const saved = data.roles.filter((r) => r.on).map((r) => r.key);
  const dirty = [...saved].sort().join(",") !== [...chosen].sort().join(",");
  const save = async () => {
    try {
      const r = await updateCarWashRoles(token, chosen);
      setData(r);
      setChosen(r.roles.filter((x) => x.on).map((x) => x.key));
    } catch (e) {
      fail("Could not save", e);
    }
  };
  return (
    <Card title="Car wash roles" hint="The staff roles that run the car wash. They get the Car wash tab.">
      {data.roles.map((role) => (
        <View key={role.key} style={styles.line}>
          <Text style={styles.body}>{role.label}</Text>
          <Switch
            value={chosen.includes(role.key)}
            onValueChange={(on) => setChosen(on ? Array.from(new Set([...chosen, role.key])) : chosen.filter((k) => k !== role.key))}
          />
        </View>
      ))}
      <Button disabled={!dirty} onPress={save}>
        Save roles
      </Button>
    </Card>
  );
}

function BaysCard({ token, sites }: { token: string; sites: { id: string; name: string }[] }) {
  const [bays, setBays] = useState<CarWashBay[] | null>(null);
  const [editing, setEditing] = useState<{ id?: string; siteId: string; name: string; active: boolean; kind: WashKind } | null>(null);
  const load = useCallback(() => {
    listCarWashBays(token)
      .then(setBays)
      .catch((e) => {
        setBays([]);
        fail("Could not load bays", e);
      });
  }, [token]);
  useEffect(load, [load]);
  const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? "Another site";

  const save = async () => {
    if (!editing) return;
    try {
      await saveCarWashBay(token, { siteId: editing.siteId, name: editing.name.trim(), active: editing.active, kind: editing.kind }, editing.id);
      setEditing(null);
      load();
    } catch (e) {
      fail("Could not save the bay", e);
    }
  };
  const remove = (bay: CarWashBay) =>
    appAlert("Remove from the car wash?", `${bay.name} stays in the site layout.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => deleteCarWashBay(token, bay.id).then(load).catch((e) => fail("Could not delete", e)),
      },
    ]);

  return (
    <Card title="Bays and lanes" hint="These are spaces in your site layout. Design and print their QR posters on the web, under QR codes.">
      <Button disabled={sites.length === 0} onPress={() => setEditing({ siteId: sites[0]?.id ?? "", name: "", active: true, kind: "wash_bay" })}>
        Add bay or lane
      </Button>
      {bays === null ? <ActivityIndicator color={colors.primary} /> : null}
      {bays?.length === 0 ? <Text style={styles.muted}>No bays or lanes yet.</Text> : null}
      {bays && bays.length > 0 ? (
        <SearchableList items={bays} fields={(b) => [b.name, b.code]} label="Search bays">
          {(shown) => (
            <View style={styles.stack}>
              {shown.map((b) => (
                <Row key={b.id} title={`${b.name}${b.active ? "" : " (off)"}`} sub={`${WASH_KIND_LABEL[b.kind]}, ${siteName(b.siteId)}`}>
                  <IconButton icon="create-outline" label={`Edit ${b.name}`} onPress={() => setEditing({ id: b.id, siteId: b.siteId, name: b.name, active: b.active, kind: b.kind })} />
                  <IconButton icon="trash-outline" label={`Delete ${b.name}`} onPress={() => remove(b)} />
                </Row>
              ))}
            </View>
          )}
        </SearchableList>
      ) : null}
      {editing ? (
        <Sheet title={`${editing.id ? "Edit" : "New"} ${WASH_KIND_LABEL[editing.kind].toLowerCase()}`} onClose={() => setEditing(null)}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
            <ChoiceField
              label="Kind"
              value={editing.kind}
              choices={[
                { value: "wash_bay", label: "Wash bay (the car stands still)" },
                { value: "wash_lane", label: "Wash lane (drive-through)" },
              ]}
              onChange={(v) => setEditing({ ...editing, kind: v === "wash_lane" ? "wash_lane" : "wash_bay" })}
            />
            <InputField label="Name" value={editing.name} onChange={(name) => setEditing({ ...editing, name })} />
            <ChoiceField
              label="Site"
              value={editing.siteId}
              choices={sites.map((s) => ({ value: s.id, label: s.name }))}
              onChange={(siteId) => setEditing({ ...editing, siteId })}
            />
            <View style={styles.line}>
              <Text style={styles.body}>In use</Text>
              <Switch value={editing.active} onValueChange={(active) => setEditing({ ...editing, active })} />
            </View>
            <Button disabled={!editing.name.trim() || !editing.siteId} onPress={save}>
              Save
            </Button>
          </ScrollView>
        </Sheet>
      ) : null}
    </Card>
  );
}

const emptyPackage = (siteId: string | null, kind: "package" | "addon"): CarWashPackageInput => ({
  siteId,
  kind,
  name: "",
  description: "",
  priceCents: 0,
  durationMinutes: 30,
  checklistTemplateId: null,
  active: true,
});

function PackagesCard({ token, sites, tenantWide }: { token: string; sites: { id: string; name: string }[]; tenantWide: boolean }) {
  const [items, setItems] = useState<CarWashPackage[] | null>(null);
  const [starting, setStarting] = useState(false);
  const [editing, setEditing] = useState<{ id?: string; input: CarWashPackageInput; price: string } | null>(null);
  const load = useCallback(() => {
    listCarWashPackages(token)
      .then(setItems)
      .catch((e) => {
        setItems([]);
        fail("Could not load packages", e);
      });
  }, [token]);
  useEffect(load, [load]);
  const siteName = (id: string | null) => (id === null ? "All sites" : (sites.find((s) => s.id === id)?.name ?? "Another site"));
  const patch = (change: Partial<CarWashPackageInput>) => setEditing((e) => e && { ...e, input: { ...e.input, ...change } });
  const cents = editing ? randsToCents(editing.price) : null;

  const save = async () => {
    if (!editing || cents === null) return;
    try {
      await saveCarWashPackage(token, { ...editing.input, name: editing.input.name.trim(), priceCents: cents }, editing.id);
      setEditing(null);
      load();
    } catch (e) {
      fail("Could not save", e);
    }
  };
  const remove = (p: CarWashPackage) =>
    appAlert("Delete this item?", p.name, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteCarWashPackage(token, p.id).then(load).catch((e) => fail("Could not delete", e)),
      },
    ]);
  const start = (kind: "package" | "addon") =>
    setEditing({ input: emptyPackage(tenantWide ? null : (sites[0]?.id ?? null), kind), price: "" });

  return (
    <Card title="Packages and add-ons" hint="The wash menu. Checklists come from tasks: link one to a package on the web console.">
      <View style={styles.actions}>
        <Button fullWidth={false} onPress={() => start("package")}>
          Add package
        </Button>
        <Button fullWidth={false} variant="outline" onPress={() => setStarting(true)}>
          Start from templates
        </Button>
        <Button fullWidth={false} variant="outline" onPress={() => start("addon")}>
          Add add-on
        </Button>
      </View>
      {items === null ? <ActivityIndicator color={colors.primary} /> : null}
      {items?.length === 0 ? <Text style={styles.muted}>Nothing on the menu yet.</Text> : null}
      {items && items.length > 0 ? (
        <SearchableList items={items} fields={(p) => [p.name, p.description]} label="Search the menu">
          {(shown) => (
            <View style={styles.stack}>
              {shown.map((p) => (
                <Row
                  key={p.id}
                  title={`${p.name}${p.active ? "" : " (off)"}`}
                  sub={`${p.kind === "addon" ? "Add-on" : "Package"}, ${formatMoney(p.priceCents)}, ${p.durationMinutes} min, ${siteName(p.siteId)}`}
                >
                  {tenantWide || p.siteId !== null ? (
                    <>
                      <IconButton icon="create-outline" label={`Edit ${p.name}`} onPress={() => setEditing({ id: p.id, input: p, price: String(p.priceCents / 100) })} />
                      <IconButton icon="trash-outline" label={`Delete ${p.name}`} onPress={() => remove(p)} />
                    </>
                  ) : null}
                </Row>
              ))}
            </View>
          )}
        </SearchableList>
      ) : null}
      {starting ? (
        <TemplatesSheet
          token={token}
          sites={sites}
          onClose={() => setStarting(false)}
          onAdded={() => {
            setStarting(false);
            load();
          }}
        />
      ) : null}
      {editing ? (
        <Sheet title={`${editing.id ? "Edit" : "New"} ${editing.input.kind === "addon" ? "add-on" : "package"}`} onClose={() => setEditing(null)}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
            <InputField label="Name" value={editing.input.name} onChange={(name) => patch({ name })} maxLength={120} />
            <InputField label="Description" value={editing.input.description} onChange={(description) => patch({ description })} maxLength={300} />
            <InputField label="Price (rand)" keyboard="decimal-pad" value={editing.price} onChange={(price) => setEditing({ ...editing, price })} maxLength={9} />
            <InputField
              label="Minutes"
              keyboard="number-pad"
              maxLength={3}
              value={String(editing.input.durationMinutes)}
              onChange={(text) => patch({ durationMinutes: Math.max(1, Math.min(600, Number(text.replace(/\D/g, "")) || 1)) })}
            />
            <ChoiceField
              label="Site"
              value={editing.input.siteId ?? ALL}
              choices={[...(tenantWide ? [{ value: ALL, label: "All sites" }] : []), ...sites.map((s) => ({ value: s.id, label: s.name }))]}
              onChange={(v) => patch({ siteId: v === ALL ? null : v, checklistTemplateId: null })}
            />
            <View style={styles.line}>
              <Text style={styles.body}>On the menu</Text>
              <Switch value={editing.input.active} onValueChange={(active) => patch({ active })} />
            </View>
            <Button disabled={!editing.input.name.trim() || cents === null} onPress={save}>
              Save
            </Button>
          </ScrollView>
        </Sheet>
      ) : null}
    </Card>
  );
}

function ConfigCard({
  part,
  token,
  config,
  onSaved,
}: {
  part: "arrivals" | "payments" | "ratings";
  token: string;
  config: CarWashConfig;
  onSaved: (c: CarWashConfig) => void;
}) {
  const [draft, setDraft] = useState(config);
  const dirty = JSON.stringify(draft) !== JSON.stringify(config);
  const save = async () => {
    try {
      const saved = await updateCarWashConfig(token, draft);
      onSaved(saved);
      setDraft(saved);
    } catch (e) {
      fail("Could not save", e);
    }
  };
  const toggle = (key: "requirePlate" | "askDamageNote" | "askRating", label: string) => (
    <View style={styles.line}>
      <Text style={styles.body}>{label}</Text>
      <Switch value={draft[key]} onValueChange={(on) => setDraft({ ...draft, [key]: on })} />
    </View>
  );
  const heading = {
    arrivals: { title: "Arrivals", hint: "Photos and sign-off follow the task's own evidence rules." },
    payments: { title: "Payments and drive-offs", hint: "How customers pay, and when an unpaid finished wash counts as a drive-off." },
    ratings: { title: "Ratings and client portal", hint: "The rating question, and the wording clients see when they agree to marketing." },
  }[part];
  return (
    <Card title={heading.title} hint={heading.hint}>
      {part === "arrivals" ? (
        <>
          {toggle("requirePlate", "Number plate is required")}
          {toggle("askDamageNote", "Ask for damage already on the car")}
        </>
      ) : null}
      {part === "payments" ? (
        <>
          {METHODS.map((m) => (
            <View key={m.key} style={styles.line}>
              <Text style={styles.body}>Pay by {m.label}</Text>
              <Switch
                value={draft.payMethods.includes(m.key)}
                onValueChange={(on) => {
                  const next = on ? [...draft.payMethods, m.key] : draft.payMethods.filter((k) => k !== m.key);
                  if (next.length > 0) setDraft({ ...draft, payMethods: Array.from(new Set(next)) });
                }}
              />
            </View>
          ))}
          <InputField
            label="Minutes after done before it counts as a drive-off"
            keyboard="number-pad"
            maxLength={4}
            value={String(draft.driveOffMinutes)}
            onChange={(text) => setDraft({ ...draft, driveOffMinutes: Math.max(1, Math.min(1440, Number(text.replace(/\D/g, "")) || 1)) })}
          />
        </>
      ) : null}
      {part === "ratings" ? (
        <>
          {toggle("askRating", "Ask for a rating")}
          <InputField label="Rating question" maxLength={200} value={draft.ratingPrompt} onChange={(ratingPrompt) => setDraft({ ...draft, ratingPrompt })} />
          <InputField label="Marketing agreement wording" maxLength={200} value={draft.marketingConsentText} onChange={(marketingConsentText) => setDraft({ ...draft, marketingConsentText })} />
          <Text style={styles.muted}>Shown beside the tick box when a customer creates an account from a bay QR page.</Text>
        </>
      ) : null}
      <Button disabled={!dirty || !draft.ratingPrompt.trim() || !draft.marketingConsentText.trim()} onPress={save}>
        Save
      </Button>
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    menuRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    menuIcon: { width: 44, height: 44, borderRadius: radius.lg, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
    back: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start", paddingVertical: spacing.xs },
    backText: { fontSize: typography.small, fontWeight: "700", color: colors.primary },
    card: { gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    cardTitle: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    body: { fontSize: typography.body, color: colors.foreground, flex: 1 },
    line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  }),
);

/** Starter packages and add-ons to add in one go. Each package comes with a task checklist for the chosen site. */
function TemplatesSheet({
  token,
  sites,
  onClose,
  onAdded,
}: {
  token: string;
  sites: { id: string; name: string }[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const [templates, setTemplates] = useState<CarWashTemplate[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  useEffect(() => {
    listCarWashTemplates(token)
      .then(setTemplates)
      .catch((e) => {
        setTemplates([]);
        fail("Could not load templates", e);
      });
  }, [token]);

  const add = async () => {
    try {
      const result = await applyCarWashTemplates(token, siteId, chosen);
      appAlert(
        result.added.length ? `Added ${result.added.length}` : "Already on the menu",
        result.skipped.length ? `${result.skipped.length} were already there.` : "",
      );
      onAdded();
    } catch (e) {
      fail("Could not add the templates", e);
    }
  };

  return (
    <Sheet title="Start from templates" onClose={onClose}>
      {templates === null ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
          <Text style={styles.muted}>
            Packages come with a checklist, saved as a task checklist for the site. Prices are a starting point.
          </Text>
          <ChoiceField label="Site" value={siteId} choices={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={setSiteId} />
          <SearchableList items={templates} fields={(t) => [t.name, t.description]} label="Search templates">
            {(shown) => (
              <View style={styles.stack}>
                {shown.map((t) => (
                  <View key={t.key} style={styles.line}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.body}>{t.name}</Text>
                      <Text style={styles.muted}>
                        {t.kind === "addon" ? "Add-on" : "Package"}, {formatMoney(t.priceCents)}, {t.durationMinutes} min
                        {t.steps.length > 0 ? `, ${t.steps.length} checklist steps` : ""}
                      </Text>
                    </View>
                    <Switch
                      value={chosen.includes(t.key)}
                      onValueChange={(on) => setChosen(on ? Array.from(new Set([...chosen, t.key])) : chosen.filter((k) => k !== t.key))}
                    />
                  </View>
                ))}
              </View>
            )}
          </SearchableList>
          <Button disabled={!siteId || chosen.length === 0} onPress={add}>
            {chosen.length ? `Add ${chosen.length}` : "Add"}
          </Button>
        </ScrollView>
      )}
    </Sheet>
  );
}
