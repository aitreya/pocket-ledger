import { AppIcon } from "@/components/AppIcon";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import {
  CategoryIcon,
  CategoryPickerSheet,
  ListGroup,
  ListRow,
  PressScale,
  SegmentedControl,
  TagInput,
} from "@/components";
import { parsedFromMessage } from "@/dao/rawMessages";
import { categorize, type CategorizeResult } from "@/ingestion/categorizer";
import { normalizeMerchantName } from "@/ingestion/rules/normalize";
import { isSelfTransfer } from "@/ingestion/selfTransfer";
import { isAggregatorVpa } from "@/ingestion/upiClassifier";
import { formatWhen, resolveOccurredAt } from "@/lib/date";
import { prettyMerchant } from "@/lib/merchant";
import { groupAmountInput, parseAmount, RUPEE, sanitizeAmountInput } from "@/lib/money";
import { displayMerchant as tidyMerchant } from "@/lib/merchantName";
import { useAutomationStore } from "@/store/automationStore";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { tabularNums, typography, useTheme } from "@/theme";
import type { RawMessage, TransactionInput, TxType, UpiClass } from "@/types";
import type { LearnDecision } from "./useReviewQueue";

/** What the stack can ask of the card on top (buttons and swipes live in the stack). */
export interface ReviewCardHandle {
  /** Commits the card. Returns false (and does nothing) when it can't be added yet. */
  confirm: () => boolean;
}

const UPI_CLASS_LABEL: Partial<Record<UpiClass, string>> = {
  BUSINESS: "Business",
  PERSONAL: "Person",
  UTILITY: "Utility",
  GOVERNMENT: "Government",
};

interface ReviewCardProps {
  message: RawMessage;
  /** Other pending messages from the same merchant / UPI ID. */
  siblings: RawMessage[];
  onConfirm: (input: TransactionInput, learn: LearnDecision) => void;
  /** "Add all as …": commit this card and every sibling with the same category. */
  onBatch: (input: TransactionInput, learn: LearnDecision, siblings: RawMessage[]) => void;
  ref?: Ref<ReviewCardHandle>;
}

export function ReviewCard({ message, siblings, onConfirm, onBatch, ref }: ReviewCardProps) {
  const { colors } = useTheme();
  const categories = useMetaStore((s) => s.categories);
  const tags = useMetaStore((s) => s.tags);
  const profileId = useLedgerStore((s) => s.profileId);
  const tagsById = useMemo(() => new Map(tags.map((t) => [t.id, t.name])), [tags]);

  const parsed = parsedFromMessage(message);
  const ownName = useAutomationStore((s) => s.ownName);
  const selfTransfer = isSelfTransfer(parsed, ownName);
  const timestamp = resolveOccurredAt(parsed?.occurredAt, message.receivedAt);
  const upiId = parsed?.upiId ?? null;
  // A QR/gateway VPA changes per transaction — useless as a learning key, so
  // never offer "Just this UPI ID" for it; steer to the merchant name instead.
  const isAggregator = upiId ? isAggregatorVpa(upiId) : false;
  const canLearnUpi = !!upiId && !isAggregator;

  const [amountRaw, setAmountRaw] = useState(
    parsed?.amount != null
      ? Number.isInteger(parsed.amount)
        ? String(parsed.amount)
        : parsed.amount.toFixed(2)
      : ""
  );
  const [type, setType] = useState<TxType>(parsed?.type ?? "DEBIT");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [note, setNote] = useState(tidyMerchant(parsed?.merchant));
  // The merchant the learning hierarchy keys on. Recomputed when the Title blurs.
  const [merchantNorm, setMerchantNorm] = useState<string | null>(
    parsed?.merchantNorm ?? null
  );
  const [excluded, setExcluded] = useState(false);
  const [catSheet, setCatSheet] = useState(false);
  const [rawExpanded, setRawExpanded] = useState(false);

  // Pre-fill from the route hierarchy (re-run live so it reflects the latest
  // routes, even ones taught since this message was ingested).
  const [prefill, setPrefill] = useState<CategorizeResult | null>(null);
  const touchedCat = useRef(false);
  const touchedTags = useRef(false);
  const touchedLearn = useRef(false);

  // Learning ("Remember this merchant"), opt-in, default OFF.
  const [remember, setRemember] = useState(false);
  const [scope, setScope] = useState<"UPI" | "MERCHANT">(
    canLearnUpi ? "UPI" : "MERCHANT"
  );
  const [personName, setPersonName] = useState("");
  // What to remember for a merchant rule — editable, so the user can keep the
  // whole title or just the distinctive words instead of the auto-picked token.
  const [learnPattern, setLearnPattern] = useState(parsed?.merchantNorm ?? "");

  const namesForTagIds = (ids: string[]) =>
    ids.map((id) => tagsById.get(id)).filter((n): n is string => !!n);

  useEffect(() => {
    let alive = true;
    (async () => {
      const result = await categorize({
        upiId,
        upiClass: parsed?.upiClass ?? null,
        merchantNorm: parsed?.merchantNorm ?? null,
        merchant: parsed?.merchant ?? null,
      });
      if (!alive) return;
      setPrefill(result);
      if (!touchedCat.current && result.categoryId) {
        setCategoryId((cur) => cur ?? result.categoryId);
      }
      if (!touchedTags.current && result.tagIds.length) {
        const names = namesForTagIds(result.tagIds);
        if (names.length) setTagNames((cur) => (cur.length ? cur : names));
      }
    })();
    return () => {
      alive = false;
    };
    // Mount-once per card (keyed by message.id in the stack).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the title is edited, re-derive the merchant and look it up in the
  // learned rules again — and refresh what "Remember" would store.
  const recategorizeFromTitle = async () => {
    const title = note.trim();
    const norm = normalizeMerchantName(title);
    setMerchantNorm(norm);
    if (!touchedLearn.current) setLearnPattern(norm ?? "");
    const result = await categorize({
      upiId,
      upiClass: parsed?.upiClass ?? null,
      merchantNorm: norm,
      merchant: title || null,
    });
    setPrefill(result);
    // Only adopt the match when an actual rule fired — don't wipe a manual pick.
    if (result.routeId) {
      if (result.categoryId) {
        touchedCat.current = false;
        setCategoryId(result.categoryId);
      }
      const names = namesForTagIds(result.tagIds);
      if (names.length) {
        touchedTags.current = false;
        setTagNames(names);
      }
    }
  };

  const amount = parseAmount(amountRaw);
  const canConfirm = amount > 0 && !!profileId;
  const category = categories.find((c) => c.id === categoryId) ?? null;

  const upiClass = prefill?.upiClass ?? parsed?.upiClass ?? null;
  const isPersonal = upiClass === "PERSONAL";
  const fromRoute = !!prefill?.routeId;
  const categoryChanged = (categoryId ?? null) !== (prefill?.categoryId ?? null);
  // A route pre-filled this card and the user changed the category → the switch
  // becomes "Update this rule" instead of creating a new one.
  const correcting = fromRoute && categoryChanged;
  const canLearn = correcting || canLearnUpi || !!merchantNorm;

  const displayMerchant = prefill?.displayName || tidyMerchant(parsed?.merchant) || "Unknown";

  const pickCategory = (id: string | null) => {
    touchedCat.current = true;
    setCategoryId(id);
  };
  const changeTags = (names: string[]) => {
    touchedTags.current = true;
    setTagNames(names);
  };

  const build = (): [TransactionInput, LearnDecision] => {
    const learnedPattern = learnPattern.trim() || merchantNorm || "";
    const merchantLabel =
      prefill?.displayName ?? prettyMerchant(learnedPattern || null);
    const displayName =
      scope === "UPI" && isPersonal ? personName.trim() || null : merchantLabel;
    return [
      {
        profileId: profileId!,
        categoryId,
        amount,
        type,
        timestamp,
        note: note.trim() || null,
        tagNames,
        excluded,
      },
      {
        matchedRouteId: prefill?.routeId ?? null,
        categoryChanged,
        remember,
        scope,
        upiId,
        upiClass,
        merchantNorm: learnedPattern || null,
        displayName,
      },
    ];
  };

  const confirm = () => {
    if (!canConfirm) return false;
    onConfirm(...build());
    return true;
  };

  useImperativeHandle(ref, () => ({ confirm }));

  const batch = () => {
    if (!canConfirm || !category) return;
    onBatch(...build(), siblings);
  };

  const amountTint = amount <= 0 ? colors.textTertiary : type === "CREDIT" ? colors.positive : colors.text;
  const classLabel = upiClass ? UPI_CLASS_LABEL[upiClass] : undefined;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        <View style={styles.top}>
          <Text style={[typography.footnote, { color: colors.textSecondary }]}>
            {formatWhen(timestamp)}
            {classLabel ? ` · ${classLabel}` : ""}
          </Text>
          <View style={styles.amountRow}>
            <Text style={[styles.rupee, { color: amountTint }]}>
              {type === "CREDIT" ? "+" : ""}
              {RUPEE}
            </Text>
            <TextInput
              value={amountRaw ? groupAmountInput(amountRaw) : ""}
              onChangeText={(t) => setAmountRaw(sanitizeAmountInput(t))}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textTertiary}
              cursorColor={colors.accent}
              selectionColor={colors.accent}
              accessibilityLabel="Amount"
              style={[styles.amountInput, tabularNums, { color: amountTint }]}
            />
          </View>
          <Text style={[typography.headline, { color: colors.text }]} numberOfLines={1}>
            {displayMerchant}
          </Text>
          {upiId ? (
            <Text style={[typography.footnote, tabularNums, { color: colors.textTertiary }]} numberOfLines={1}>
              {upiId}
            </Text>
          ) : null}
        </View>

        {selfTransfer ? (
          <View
            accessibilityRole="alert"
            style={[styles.transferHint, { backgroundColor: colors.surfaceHigh }]}
          >
            <AppIcon name="ArrowsLeftRight" size={20} color={colors.caution} weight="bold" />
            <View style={styles.flex}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                Looks like a transfer between your own accounts
              </Text>
              <Text style={[typography.footnote, { color: colors.textSecondary }]}>
                It names you. Tap Ignore to leave it out, or add it if it’s real money in or out.
              </Text>
            </View>
          </View>
        ) : null}

        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Category: ${category?.name ?? "None"}`}
          onPress={() => setCatSheet(true)}
          style={[styles.catChip, { backgroundColor: colors.surfaceHigh }]}
        >
          {category ? (
            <CategoryIcon color={category.color} icon={category.icon} size={26} />
          ) : (
            <AppIcon name="Tag" size={18} color={colors.textSecondary} />
          )}
          <Text
            style={[typography.bodyStrong, { color: category ? colors.text : colors.textSecondary }]}
            numberOfLines={1}
          >
            {category?.name ?? "Pick a category"}
          </Text>
          <AppIcon name="CaretDown" size={14} color={colors.textTertiary} />
        </PressScale>

        {siblings.length ? (
          category ? (
            <PressScale
              accessibilityRole="button"
              onPress={batch}
              disabled={!canConfirm}
              style={[styles.batch, { backgroundColor: colors.accentSoft }]}
            >
              <AppIcon name="Checks" size={18} color={colors.accent} weight="bold" />
              <Text style={[typography.bodyStrong, styles.flex, { color: colors.accent }]} numberOfLines={2}>
                Add all {siblings.length + 1} from {displayMerchant} as {category.name}
              </Text>
            </PressScale>
          ) : (
            <Text style={[typography.footnote, styles.batchHint, { color: colors.textSecondary }]}>
              {siblings.length} more from {displayMerchant} waiting. Pick a category to add them all at once.
            </Text>
          )
        ) : null}

        <SegmentedControl<TxType>
          segments={[
            { label: "Spent", value: "DEBIT" },
            { label: "Received", value: "CREDIT" },
          ]}
          value={type}
          onChange={setType}
        />

        <ListGroup raised style={styles.group}>
          <ListRow icon="Note">
            <AppIcon name="Note" size={22} color={colors.textSecondary} />
            <TextInput
              value={note}
              onChangeText={setNote}
              onBlur={recategorizeFromTitle}
              placeholder="Add a title"
              placeholderTextColor={colors.textTertiary}
              cursorColor={colors.accent}
              selectionColor={colors.accent}
              accessibilityLabel="Title"
              style={[typography.body, styles.inlineInput, { color: colors.text }]}
            />
          </ListRow>
          <ListRow icon="Tag">
            <AppIcon name="Tag" size={22} color={colors.textSecondary} />
            <View style={styles.flex}>
              <TagInput bare value={tagNames} onChange={changeTags} />
            </View>
          </ListRow>
          {canLearn ? (
            <ListRow
              icon="Sparkle"
              title={correcting ? "Update this rule" : "Remember this merchant"}
              subtitle={
                remember && correcting
                  ? `Updates ${prefill?.displayName ?? prefill?.route?.pattern ?? "the matching rule"}`
                  : undefined
              }
              switchValue={remember}
              onSwitchChange={setRemember}
            />
          ) : null}
          <ListRow
            icon="Prohibit"
            title="Exclude from totals"
            switchValue={excluded}
            onSwitchChange={setExcluded}
          />
        </ListGroup>

        {remember && !correcting ? (
          isPersonal && canLearnUpi && scope === "UPI" ? (
            <View style={styles.scopeBox}>
              <Text style={[typography.footnote, { color: colors.textSecondary }]}>Who is {upiId}?</Text>
              <TextInput
                value={personName}
                onChangeText={setPersonName}
                placeholder="Name (optional)"
                placeholderTextColor={colors.textTertiary}
                style={[typography.body, styles.well, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
              />
            </View>
          ) : (
            <View style={styles.scopeBox}>
              {canLearnUpi ? (
                <ScopeOption
                  label="Just this UPI ID"
                  hint={upiId ?? undefined}
                  selected={scope === "UPI"}
                  onPress={() => setScope("UPI")}
                />
              ) : null}
              {merchantNorm || learnPattern ? (
                <ScopeOption
                  label="This merchant"
                  selected={scope === "MERCHANT"}
                  onPress={() => setScope("MERCHANT")}
                />
              ) : null}
              {scope === "MERCHANT" ? (
                <TextInput
                  value={learnPattern}
                  onChangeText={(t) => {
                    touchedLearn.current = true;
                    setLearnPattern(t);
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  placeholder="Words to remember"
                  placeholderTextColor={colors.textTertiary}
                  style={[typography.body, styles.well, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
                />
              ) : null}
              {isAggregator ? (
                <Text style={[typography.footnote, { color: colors.textTertiary }]}>
                  QR or gateway code, so it’s saved by merchant name.
                </Text>
              ) : null}
            </View>
          )
        ) : null}

        <PressScale
          accessibilityRole="button"
          accessibilityState={{ expanded: rawExpanded }}
          onPress={() => setRawExpanded((v) => !v)}
          scaleTo={0.99}
          haptic={null}
          style={styles.rawHeader}
        >
          <AppIcon name="Envelope" size={16} color={colors.textTertiary} />
          <Text style={[typography.footnote, styles.flex, { color: colors.textTertiary }]} numberOfLines={1}>
            Original {message.channel === "EMAIL" ? "email" : "SMS"} · {message.sender}
          </Text>
          <AppIcon name={rawExpanded ? "CaretUp" : "CaretDown"} size={14} color={colors.textTertiary} />
        </PressScale>
        {rawExpanded ? (
          <Text
            selectable
            style={[typography.footnote, styles.rawBody, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
          >
            {message.body}
          </Text>
        ) : null}
      </ScrollView>

      <CategoryPickerSheet
        visible={catSheet}
        onClose={() => setCatSheet(false)}
        selectedId={categoryId}
        onSelect={pickCategory}
        firstOption={{ label: "No category" }}
        allowCreate
      />
    </View>
  );
}

function ScopeOption({
  label,
  hint,
  selected,
  onPress,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      haptic="select"
      style={styles.scopeRow}
    >
      <AppIcon
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={18}
        color={selected ? colors.accent : colors.textTertiary}
      />
      <View style={styles.flex}>
        <Text style={[typography.body, { color: colors.text }]}>{label}</Text>
        {hint ? (
          <Text style={[typography.footnote, tabularNums, { color: colors.textTertiary }]} numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: 28, overflow: "hidden" },
  body: { padding: 20, gap: 16, paddingBottom: 24 },
  flex: { flex: 1 },
  top: { alignItems: "center", gap: 4, paddingTop: 4 },
  amountRow: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  rupee: { fontSize: 28, fontWeight: "500", marginRight: 2 },
  amountInput: { fontSize: 44, fontWeight: "700", letterSpacing: -1.2, padding: 0, minWidth: 40 },
  catChip: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 8,
    paddingRight: 14,
    paddingVertical: 7,
    borderRadius: 999,
    minHeight: 42,
    maxWidth: "90%",
  },
  batch: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 16 },
  batchHint: { textAlign: "center" },
  transferHint: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14, borderRadius: 16 },
  group: {},
  inlineInput: { flex: 1, paddingVertical: 0, paddingHorizontal: 0 },
  scopeBox: { gap: 8, paddingHorizontal: 4 },
  scopeRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  well: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  rawHeader: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingHorizontal: 4 },
  rawBody: { padding: 12, borderRadius: 12 },
});
