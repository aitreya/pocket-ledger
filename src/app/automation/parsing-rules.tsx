import { AppIcon } from "@/components/AppIcon";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Switch } from "@/components/Switch";
import { Text, TextInput } from "@/components/Text";
import { Badge, Button, ListRow, Screen, SegmentedControl, useToast } from "@/components";
import {
  createParsingRule,
  deleteParsingRule,
  listParsingRules,
  type ParsingRuleInput,
  setParsingRuleEnabled,
  updateParsingRule,
} from "@/dao/parsingRules";
import { testRule } from "@/ingestion/ruleEngine";
import { draftFromExample, generateRuleBody } from "@/ingestion/ruleFromExample";
import { formatWhen } from "@/lib/date";
import { radius, useTheme } from "@/theme";
import type { ParsingRule, RuleChannel, TxTypeMode } from "@/types";

const MONO = Platform.OS === "ios" ? "Courier" : "monospace";
type EditorMode = "simple" | "advanced";

export default function ParsingRulesScreen() {
  const { colors } = useTheme();
  const [rules, setRules] = useState<ParsingRule[]>([]);
  const [editing, setEditing] = useState<ParsingRule | "new" | null>(null);

  const load = useCallback(async () => setRules(await listParsingRules()), []);
  useEffect(() => {
    load();
  }, [load]);

  if (editing) {
    return (
      <RuleEditor
        rule={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={async () => {
          setEditing(null);
          await load();
        }}
      />
    );
  }

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Rules turn a bank SMS into a transaction. Add your own for any bank the
          built-ins don’t cover. Paste a sample and it writes the rule for you.
        </Text>

        <Button label="New rule" icon="add" onPress={() => setEditing("new")} />

        {rules.map((r) => (
          <ListRow
            key={r.id}
            standalone
            title={r.label}
            subtitle={
              (r.senderPattern || "any sender") + " · " + r.typeMode + " · " + CHANNEL_LABEL[r.channel]
            }
            onPress={() => setEditing(r)}
            trailing={
              <View style={styles.rowTrailing}>
                <Badge label={r.source === "SEED" ? "Built-in" : "Custom"} />
                <Switch
                  value={r.enabled}
                  onValueChange={async (v) => {
                    await setParsingRuleEnabled(r.id, v);
                    await load();
                  }}
                  trackColor={{ false: colors.surfaceHigh, true: colors.accent }}
                  thumbColor={colors.surface}
                />
              </View>
            }
          />
        ))}
      </ScrollView>
    </Screen>
  );
}

function RuleEditor({
  rule,
  onClose,
  onSaved,
}: {
  rule: ParsingRule | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
  const toast = useToast();

  const [mode, setMode] = useState<EditorMode>(rule ? "advanced" : "simple");
  const [saving, setSaving] = useState(false);

  // Shared / persisted fields.
  const [label, setLabel] = useState(rule?.label ?? "");
  const [senderPattern, setSenderPattern] = useState(rule?.senderPattern ?? "");
  const [bodyPattern, setBodyPattern] = useState(rule?.bodyPattern ?? "");
  const [typeMode, setTypeMode] = useState<TxTypeMode>(rule?.typeMode ?? "AUTO");
  const [channel, setChannel] = useState<RuleChannel>(rule?.channel ?? "SMS");
  const [merchantConst, setMerchantConst] = useState(rule?.merchantConst ?? "");
  const [dateFormats, setDateFormats] = useState((rule?.dateFormats ?? []).join(", "));
  const [priority, setPriority] = useState(String(rule?.priority ?? 100));

  // Simple-mode sample + extracted field values.
  const [sampleSender, setSampleSender] = useState("");
  const [sampleBody, setSampleBody] = useState("");
  const [fAmount, setFAmount] = useState("");
  const [fLast4, setFLast4] = useState("");
  const [fDate, setFDate] = useState("");
  const [fMerchant, setFMerchant] = useState("");

  // Advanced-mode test sample.
  const [advSender, setAdvSender] = useState("");
  const [advBody, setAdvBody] = useState("");

  // In simple mode, (re)generate the regex from the field values as they change.
  useEffect(() => {
    if (mode !== "simple" || !sampleBody.trim()) return;
    const { bodyPattern: bp, dateFormats: dfmt } = generateRuleBody(sampleBody, {
      amount: fAmount,
      last4: fLast4,
      date: fDate,
      merchant: fMerchant,
    });
    setBodyPattern(bp);
    setDateFormats(dfmt.join(", "));
  }, [mode, sampleBody, fAmount, fLast4, fDate, fMerchant]);

  const autoDetect = () => {
    const d = draftFromExample(sampleSender, sampleBody);
    setFAmount(d.values.amount ?? "");
    setFLast4(d.values.last4 ?? "");
    setFDate(d.values.date ?? "");
    setFMerchant(d.values.merchant ?? "");
    setTypeMode(d.typeMode);
    setChannel(d.channel);
    if (d.senderPattern) setSenderPattern(d.senderPattern);
    if (!label.trim() && d.senderPattern) {
      setLabel(d.senderPattern.replace("*", "") + " rule");
    }
  };

  const dateFormatList = useMemo(
    () => dateFormats.split(",").map((s) => s.trim()).filter(Boolean),
    [dateFormats]
  );

  const draftSpec = useMemo(
    () => ({
      id: rule?.id ?? "draft",
      label,
      senderPattern: senderPattern.trim() || null,
      bodyPattern,
      flags: rule?.flags ?? "i",
      typeMode,
      merchantConst: merchantConst.trim() || null,
      dateFormats: dateFormatList,
      channel,
    }),
    [rule?.id, rule?.flags, label, senderPattern, bodyPattern, typeMode, merchantConst, dateFormatList, channel]
  );

  const simpleTest = useMemo(
    () => (bodyPattern ? testRule(draftSpec, sampleSender, sampleBody) : null),
    [draftSpec, bodyPattern, sampleSender, sampleBody]
  );
  const advTest = useMemo(
    () => (bodyPattern ? testRule(draftSpec, advSender, advBody) : null),
    [draftSpec, bodyPattern, advSender, advBody]
  );

  const save = async () => {
    if (!bodyPattern.trim()) {
      toast({
        message:
          mode === "simple"
            ? "Paste a sample and tap Detect fields first."
            : "Add a body regex first.",
        type: "error",
      });
      return;
    }
    const check = testRule(draftSpec, "", "");
    if (check.error) {
      toast({ message: `Invalid regex: ${check.error}`, type: "error" });
      return;
    }
    const input: ParsingRuleInput = {
      label,
      senderPattern: draftSpec.senderPattern,
      bodyPattern,
      flags: rule?.flags ?? "i",
      typeMode,
      merchantConst: draftSpec.merchantConst,
      dateFormats: dateFormatList,
      channel,
      priority: Number.parseInt(priority, 10) || 100,
    };
    setSaving(true);
    try {
      if (rule) await updateParsingRule(rule.id, input);
      else await createParsingRule(input);
      toast({ message: "Rule saved", type: "success" });
      onSaved();
    } catch {
      toast({ message: "Couldn’t save the rule.", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!rule) return;
    Alert.alert("Delete rule?", `"${rule.label}" will be removed.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteParsingRule(rule.id);
          onSaved();
        },
      },
    ]);
  };

  return (
    <Screen edges={[]}>
      <View style={[styles.editorHeader, { borderBottomColor: colors.separator }]}>
        <Pressable accessibilityLabel="Cancel" hitSlop={8} onPress={onClose}>
          <AppIcon name="close" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.editorTitle, { color: colors.text }]}>
          {rule ? "Edit rule" : "New rule"}
        </Text>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={save} disabled={saving}>
          <Text style={[styles.save, { color: colors.accent }]}>Save</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.editorBody} keyboardShouldPersistTaps="handled">
        <Field label="Name">
          <Input value={label} onChangeText={setLabel} placeholder="e.g. Kotak UPI debit" />
        </Field>

        <SegmentedControl<EditorMode>
          segments={[
            { label: "Simple", value: "simple" },
            { label: "Advanced", value: "advanced" },
          ]}
          value={mode}
          onChange={setMode}
        />

        {mode === "simple" ? (
          <>
            <Field
              label="Paste a sample message"
              hint="An SMS or the text of a bank email. Nothing is sent anywhere."
            >
              <Input
                value={sampleSender}
                onChangeText={setSampleSender}
                placeholder="Sender e.g. AX-KOTAKB-S or alerts@hdfcbank.bank.in"
                mono
              />
              <Input
                value={sampleBody}
                onChangeText={setSampleBody}
                placeholder="Paste the full message body…"
                mono
                multiline
              />
            </Field>

            <Button
              label="Detect fields"
              icon="sparkles-outline"
              variant="secondary"
              onPress={autoDetect}
              disabled={!sampleBody.trim()}
            />

            <Text style={[styles.caption, { color: colors.textSecondary }]}>
              Applies to senders like:{" "}
              <Text style={{ fontWeight: "700" }}>{senderPattern || "—"}</Text>
            </Text>

            <Field label="Amount" hint="The value as it appears in the message.">
              <Input value={fAmount} onChangeText={setFAmount} placeholder="245.50" mono />
            </Field>
            <Field label="Account / card last 4">
              <Input value={fLast4} onChangeText={setFLast4} placeholder="4321" mono />
            </Field>
            <Field label="Date">
              <Input value={fDate} onChangeText={setFDate} placeholder="28-Jun-26" mono />
            </Field>
            <Field label="Title / merchant">
              <Input value={fMerchant} onChangeText={setFMerchant} placeholder="ZOMATO" />
            </Field>

            <Field label="Type">
              <TypeSegments value={typeMode} onChange={setTypeMode} />
            </Field>
            <Field label="Applies to">
              <ChannelSegments value={channel} onChange={setChannel} />
            </Field>

            <View style={[styles.testCard, { borderColor: colors.separator, backgroundColor: colors.surface }]}>
              <Text style={[styles.testTitle, { color: colors.text }]}>Result on your sample</Text>
              <RuleTestPreview test={simpleTest} />
            </View>
          </>
        ) : (
          <>
            <Field
              label="Sender pattern"
              hint="Allowlist-style glob; * is a wildcard, | separates alternatives. Empty = any sender."
            >
              <Input value={senderPattern} onChangeText={setSenderPattern} placeholder="*KOTAKB" mono autoCapitalize="characters" />
            </Field>
            <Field
              label="Body regex"
              hint="Named groups: (?<amount>…) (?<merchant>…) (?<last4>…) (?<date>…) (?<ref>…). Amount is required."
            >
              <Input value={bodyPattern} onChangeText={setBodyPattern} placeholder="Sent Rs\.?(?<amount>[\d,.]+) to (?<merchant>.+?) on (?<date>\d{2}-\d{2}-\d{2})" mono multiline />
            </Field>
            <Field label="Type">
              <TypeSegments value={typeMode} onChange={setTypeMode} />
            </Field>
            <Field label="Applies to" hint="Rules only run on messages of this kind.">
              <ChannelSegments value={channel} onChange={setChannel} />
            </Field>
            <Field label="Merchant fallback" hint="Used only when there’s no (?<merchant>) group.">
              <Input value={merchantConst} onChangeText={setMerchantConst} placeholder="e.g. KOTAK CC PAYMENT" />
            </Field>
            <Field label="Date formats" hint="Comma-separated date-fns formats, e.g. dd-MM-yy, dd-MMM-yy.">
              <Input value={dateFormats} onChangeText={setDateFormats} placeholder="dd-MM-yy" mono />
            </Field>
            <Field label="Priority" hint="Higher matches first. Your rules default above the built-ins.">
              <Input value={priority} onChangeText={setPriority} placeholder="100" keyboardType="number-pad" />
            </Field>

            <View style={[styles.testCard, { borderColor: colors.separator, backgroundColor: colors.surface }]}>
              <Text style={[styles.testTitle, { color: colors.text }]}>Test against a sample SMS</Text>
              <Input value={advSender} onChangeText={setAdvSender} placeholder="Sender e.g. AX-KOTAKB-S" mono />
              <Input value={advBody} onChangeText={setAdvBody} placeholder="Paste a real SMS body here…" mono multiline />
              <RuleTestPreview test={advTest} />
            </View>
          </>
        )}

        {rule ? (
          <Button label="Delete rule" variant="destructive" icon="trash" onPress={confirmDelete} />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function TypeSegments({
  value,
  onChange,
}: {
  value: TxTypeMode;
  onChange: (v: TxTypeMode) => void;
}) {
  const { colors } = useTheme();
  return (
    <SegmentedControl<TxTypeMode>
      segments={[
        { label: "Debit", value: "DEBIT", activeColor: colors.text },
        { label: "Credit", value: "CREDIT", activeColor: colors.positive },
        { label: "Auto", value: "AUTO" },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

const CHANNEL_LABEL: Record<RuleChannel, string> = {
  SMS: "SMS",
  EMAIL: "Email",
  NOTIFICATION: "Notification",
  ANY: "Any",
};

function ChannelSegments({
  value,
  onChange,
}: {
  value: RuleChannel;
  onChange: (v: RuleChannel) => void;
}) {
  return (
    <SegmentedControl<RuleChannel>
      segments={[
        { label: "SMS", value: "SMS" },
        { label: "Email", value: "EMAIL" },
        { label: "Any", value: "ANY" },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

function RuleTestPreview({ test }: { test: ReturnType<typeof testRule> | null }) {
  const { colors } = useTheme();
  if (!test) {
    return <Text style={[styles.testMuted, { color: colors.textSecondary }]}>Paste a sample to see the result.</Text>;
  }
  if (test.error) {
    return <Text style={[styles.testLine, { color: colors.text }]}>Regex error: {test.error}</Text>;
  }
  const p = test.parsed;
  return (
    <View style={styles.testResult}>
      <Text style={[styles.testLine, { color: colors.textSecondary }]}>
        Sender:{" "}
        {test.senderMatched === null
          ? "no filter"
          : test.senderMatched
            ? "matched ✓"
            : "no match ✗ (rule won’t apply)"}
      </Text>
      <Text style={[styles.testLine, { color: test.matched ? colors.positive : colors.text }]}>
        Message: {test.matched ? "matched ✓" : "no match ✗"}
      </Text>
      {test.matched && p ? (
        <>
          <Result label="Amount" value={p.amount != null ? String(p.amount) : "— (required!)"} bad={p.amount == null} />
          <Result label="Type" value={p.type ?? "—"} />
          <Result label="Title" value={p.merchant ?? "—"} />
          <Result label="Last 4" value={p.accountLast4 ?? "—"} />
          <Result label="Date" value={p.occurredAt ? formatWhen(p.occurredAt) : "—"} />
          {p.ref ? <Result label="Ref" value={p.ref} /> : null}
        </>
      ) : null}
    </View>
  );
}

function Result({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.resultRow}>
      <Text style={[styles.resultLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.resultValue, { color: bad ? colors.text : colors.text }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.text }]}>{label}</Text>
      {hint ? <Text style={[styles.fieldHint, { color: colors.textSecondary }]}>{hint}</Text> : null}
      {children}
    </View>
  );
}

function Input({
  mono,
  multiline,
  ...props
}: React.ComponentProps<typeof TextInput> & { mono?: boolean }) {
  const { colors } = useTheme();
  return (
    <TextInput
      placeholderTextColor={colors.textSecondary}
      autoCapitalize={props.autoCapitalize ?? "none"}
      autoCorrect={false}
      multiline={multiline}
      {...props}
      style={[
        styles.input,
        {
          color: colors.text,
          backgroundColor: colors.surfaceHigh,
          fontFamily: mono ? MONO : undefined,
          minHeight: multiline ? 72 : 44,
          textAlignVertical: multiline ? "top" : "center",
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
  hint: { fontSize: 13, lineHeight: 18, marginBottom: 4 },
  rowTrailing: { flexDirection: "row", alignItems: "center", gap: 10 },

  editorHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  editorTitle: { fontSize: 17, fontWeight: "700" },
  save: { fontSize: 16, fontWeight: "700" },
  editorBody: { padding: 16, gap: 16 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 14, fontWeight: "700" },
  fieldHint: { fontSize: 12, lineHeight: 16 },
  caption: { fontSize: 13 },
  input: { borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },

  testCard: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  testTitle: { fontSize: 14, fontWeight: "700" },
  testMuted: { fontSize: 13 },
  testResult: { gap: 4, marginTop: 2 },
  testLine: { fontSize: 13, fontWeight: "600" },
  resultRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  resultLabel: { fontSize: 13 },
  resultValue: { fontSize: 13, fontWeight: "600", flexShrink: 1 },
});
