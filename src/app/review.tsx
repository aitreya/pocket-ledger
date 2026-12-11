import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeIn,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/AppIcon";
import { SuccessCheck } from "@/components/SuccessCheck";
import { Text } from "@/components/Text";
import { PressScale, useToast } from "@/components";
import { parsedFromMessage } from "@/dao/rawMessages";
import { ReviewCard, type ReviewCardHandle } from "@/features/review/ReviewCard";
import { useReviewQueue, type LearnDecision } from "@/features/review/useReviewQueue";
import { categorize } from "@/ingestion/categorizer";
import { isSelfTransfer } from "@/ingestion/selfTransfer";
import { isAggregatorVpa } from "@/ingestion/upiClassifier";
import { formatShortDate, resolveOccurredAt } from "@/lib/date";
import { haptics } from "@/lib/haptics";
import { displayMerchant } from "@/lib/merchantName";
import { formatAmount, formatSigned } from "@/lib/money";
import { useAutomationStore } from "@/store/automationStore";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { useReviewStore } from "@/store/reviewStore";
import { tabularNums, typography, useTheme } from "@/theme";
import { springs } from "@/theme/motion";
import type { RawMessage, TransactionInput } from "@/types";

const SWIPE_AT = 110;

/** Messages from the same payee get the same key (stable UPI ID, else merchant). */
function payeeKey(m: RawMessage): string | null {
  const p = parsedFromMessage(m);
  if (p?.upiId && !isAggregatorVpa(p.upiId)) return `u:${p.upiId.toLowerCase()}`;
  if (p?.merchantNorm) return `m:${p.merchantNorm}`;
  return null;
}

/** A sibling's own amount/date/title on top of the reviewed card's category and tags. */
function inputFor(m: RawMessage, base: TransactionInput): TransactionInput | null {
  const p = parsedFromMessage(m);
  if (!p?.amount) return null;
  return {
    ...base,
    amount: p.amount,
    type: p.type ?? base.type,
    timestamp: resolveOccurredAt(p.occurredAt, m.receivedAt),
    note: p.merchant ?? base.note,
  };
}

/**
 * Review detected transactions. Card mode: swipe right to add, left for later.
 * List mode: tick several and add or ignore them together. The queue reloads
 * every time the screen opens. Spec: plan/redesign/screens.md §8.
 */
export default function ReviewScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const profileId = useLedgerStore((s) => s.profileId);
  const tags = useMetaStore((s) => s.tags);
  const { current, queue, total, loading, confirm, undoConfirm, dismiss, skip } = useReviewQueue();

  const [busy, setBusy] = useState(false);
  const acting = useRef(false);
  const [mode, setMode] = useState<"cards" | "list">("cards");
  const [reviewed, setReviewed] = useState(0);
  const [done, setDone] = useState(0);
  const [skipNonce, setSkipNonce] = useState(0);
  const newAccounts = useRef<string[]>([]);
  const cardRef = useRef<ReviewCardHandle>(null);
  const setScreenOpen = useReviewStore((s) => s.setScreenOpen);

  useEffect(() => {
    setScreenOpen(true);
    return () => setScreenOpen(false);
  }, [setScreenOpen]);

  // One action at a time: the ref blocks a second tap that lands before React
  // re-renders the disabled buttons; the state drives the disabled styling.
  const run = async (fn: () => Promise<void> | void) => {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    try {
      await fn();
    } finally {
      acting.current = false;
      setBusy(false);
    }
  };

  const finish = () => {
    router.back();
    const n = newAccounts.current.length;
    if (n) {
      toast({
        message: `${n} new account${n > 1 ? "s" : ""} found`,
        type: "info",
        actionLabel: "Set type",
        onAction: () => router.push({ pathname: "/settings/organize", params: { tab: "accounts" } }),
      });
    }
  };

  // Queue empty: celebrate if anything was reviewed this visit, else just close.
  useEffect(() => {
    if (loading || current || busy || done) return;
    if (reviewed > 0) setDone(Date.now());
    else router.back();
  }, [loading, current, busy, done, reviewed, router]);

  const siblings = useMemo(() => {
    if (!current) return [];
    const key = payeeKey(current);
    return key ? queue.filter((m) => m.id !== current.id && payeeKey(m) === key) : [];
  }, [current, queue]);

  const commitOne = async (m: RawMessage, input: TransactionInput, learn?: LearnDecision) => {
    const r = await confirm(m, input, learn);
    if (r.newAccount) newAccounts.current.push(r.newAccount);
    return r;
  };

  const handleConfirm = (input: TransactionInput, learn: LearnDecision) =>
    run(async () => {
      const msg = current;
      if (!msg) return;
      const { txId, learned } = await commitOne(msg, input, learn);
      haptics.confirm();
      setReviewed((n) => n + 1);
      toast({
        message: learned ? `Added · learned ${learned}` : `Added ${formatSigned(input.amount, input.type)}`,
        actionLabel: "Undo",
        type: "success",
        onAction: () => {
          setReviewed((n) => Math.max(0, n - 1));
          undoConfirm(msg, txId);
        },
      });
    });

  const handleBatch = (input: TransactionInput, learn: LearnDecision, sibs: RawMessage[]) =>
    run(async () => {
      const msg = current;
      if (!msg) return;
      const added: { msg: RawMessage; txId: string }[] = [];
      const first = await commitOne(msg, input, learn);
      added.push({ msg, txId: first.txId });
      for (const s of sibs) {
        const i = inputFor(s, input);
        if (!i) continue;
        const r = await commitOne(s, i);
        added.push({ msg: s, txId: r.txId });
      }
      haptics.confirm();
      setReviewed((n) => n + added.length);
      toast({
        message: `Added ${added.length} from ${displayMerchant(input.note) || "this merchant"}`,
        actionLabel: "Undo",
        type: "success",
        onAction: async () => {
          setReviewed((n) => Math.max(0, n - added.length));
          for (const a of added) await undoConfirm(a.msg, a.txId);
        },
      });
    });

  const handleLater = () => {
    const msg = current;
    if (!msg) return;
    run(() => {
      skip(msg);
      setSkipNonce((n) => n + 1);
    });
  };

  const handleIgnore = () => {
    const msg = current;
    if (!msg) return;
    run(async () => {
      await dismiss(msg);
      haptics.reject();
      setReviewed((n) => n + 1);
    });
  };

  /** Add button and right swipe. False when the card can't be added yet. */
  const tryAdd = (): boolean => {
    if (busy) return false;
    const ok = cardRef.current?.confirm() ?? false;
    if (!ok) {
      haptics.reject();
      toast({ message: "Enter an amount first.", type: "info" });
    }
    return ok;
  };

  const position = total - queue.length + 1;
  const progress = total > 0 ? Math.min(1, (total - queue.length) / total) : 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Close review"
          hitSlop={10}
          onPress={() => router.back()}
          haptic={null}
          style={[styles.roundBtn, { backgroundColor: colors.surface }]}
        >
          <AppIcon name="CaretDown" size={20} color={colors.text} weight="bold" />
        </PressScale>
        <View style={styles.titleWrap}>
          <Text style={[typography.headline, { color: colors.text }]}>Review</Text>
          {current ? (
            <Text style={[typography.caption, tabularNums, { color: colors.textSecondary }]}>
              {mode === "cards" ? `${Math.min(position, total)} of ${total}` : `${queue.length} waiting`}
            </Text>
          ) : null}
        </View>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={mode === "cards" ? "Show as list" : "Show as cards"}
          hitSlop={10}
          onPress={() => setMode((m) => (m === "cards" ? "list" : "cards"))}
          haptic="select"
          style={[styles.roundBtn, { backgroundColor: colors.surface }]}
        >
          <AppIcon name={mode === "cards" ? "ListChecks" : "Stack"} size={20} color={colors.text} />
        </PressScale>
      </View>

      <ProgressBar progress={progress} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : !current ? (
        <View style={styles.flex} />
      ) : mode === "list" ? (
        <ReviewList
          queue={queue}
          busy={busy}
          onAdd={(msgs) =>
            run(async () => {
              for (const m of msgs) {
                const p = parsedFromMessage(m);
                if (!p?.amount || !profileId) continue;
                const c = await categorize({
                  upiId: p.upiId ?? null,
                  upiClass: p.upiClass ?? null,
                  merchantNorm: p.merchantNorm ?? null,
                  merchant: p.merchant ?? null,
                });
                const tagNames = c.tagIds
                  .map((id) => tags.find((t) => t.id === id)?.name)
                  .filter((n): n is string => !!n);
                await commitOne(m, {
                  profileId,
                  categoryId: c.categoryId,
                  amount: p.amount,
                  type: p.type ?? "DEBIT",
                  timestamp: resolveOccurredAt(p.occurredAt, m.receivedAt),
                  note: p.merchant ?? null,
                  tagNames,
                  excluded: false,
                });
              }
              haptics.confirm();
              setReviewed((n) => n + msgs.length);
              toast({ message: `Added ${msgs.length}`, type: "success" });
            })
          }
          onIgnore={(msgs) =>
            run(async () => {
              for (const m of msgs) await dismiss(m);
              haptics.reject();
              setReviewed((n) => n + msgs.length);
              toast({ message: `Ignored ${msgs.length}`, type: "info" });
            })
          }
        />
      ) : (
        <>
          <View style={styles.stack}>
            {queue.length > 1 ? (
              <View style={[styles.peek, { backgroundColor: colors.surface }]} />
            ) : null}
            <SwipeCard
              key={`${current.id}:${skipNonce}`}
              width={width}
              onRight={tryAdd}
              onLeft={handleLater}
            >
              <ReviewCard
                ref={cardRef}
                message={current}
                siblings={siblings}
                onConfirm={handleConfirm}
                onBatch={handleBatch}
              />
            </SwipeCard>
          </View>

          <View style={[styles.actions, { paddingBottom: insets.bottom + 12 }]}>
            <PressScale
              accessibilityRole="button"
              onPress={handleIgnore}
              disabled={busy}
              haptic={null}
              style={styles.textBtn}
            >
              <Text style={[typography.bodyStrong, { color: colors.textSecondary }]}>Ignore</Text>
            </PressScale>
            <PressScale
              accessibilityRole="button"
              onPress={handleLater}
              disabled={busy}
              style={[styles.pill, { backgroundColor: colors.surface }]}
            >
              <Text style={[typography.bodyStrong, { color: colors.text }]}>Later</Text>
            </PressScale>
            <PressScale
              accessibilityRole="button"
              onPress={tryAdd}
              disabled={busy}
              haptic={null}
              style={[styles.pill, styles.addBtn, { backgroundColor: colors.accent, opacity: busy ? 0.6 : 1 }]}
            >
              <AppIcon name="Check" size={18} color={colors.onAccent} weight="bold" />
              <Text style={[typography.bodyStrong, { color: colors.onAccent }]}>Add</Text>
            </PressScale>
          </View>
        </>
      )}

      <SuccessCheck
        playKey={done}
        label={`All clear. ${reviewed} reviewed.`}
        onDone={finish}
      />
    </View>
  );
}

function ProgressBar({ progress }: { progress: number }) {
  const { colors } = useTheme();
  const w = useSharedValue(progress);
  useEffect(() => {
    w.value = withSpring(progress, springs.smooth);
  }, [progress, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={[styles.track, { backgroundColor: colors.surfaceHigh }]}>
      <Animated.View style={[styles.fill, { backgroundColor: colors.accent }, fill]} />
    </View>
  );
}

/**
 * The next card grows out of the peek card behind it. A timing curve, not a
 * spring: an overshoot would push the card over the header.
 */
function cardEnter() {
  "worklet";
  return {
    initialValues: { opacity: 0.6, transform: [{ scale: 0.94 }] },
    animations: {
      opacity: withTiming(1, { duration: 160 }),
      transform: [{ scale: withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }) }],
    },
  };
}

/**
 * Drag the top card sideways. Past the threshold (or on a flick) it flies off
 * and runs the action; if `onRight` refuses, it springs back. Vertical drags
 * fall through to the card's own scroll view.
 */
function SwipeCard({
  width,
  onRight,
  onLeft,
  children,
}: {
  width: number;
  onRight: () => boolean;
  onLeft: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const x = useSharedValue(0);
  const armed = useSharedValue(0);

  const release = (dir: 1 | -1) => {
    if (dir === 1) {
      if (onRight()) x.value = withTiming(width * 1.3, { duration: 220 });
      else x.value = withSpring(0, springs.bouncy);
    } else {
      x.value = withTiming(-width * 1.3, { duration: 220 }, (fin) => {
        if (fin) runOnJS(onLeft)();
      });
    }
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-18, 18])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      x.value = e.translationX;
      const now = Math.abs(e.translationX) > SWIPE_AT ? 1 : 0;
      if (now !== armed.value) {
        armed.value = now;
        runOnJS(haptics.threshold)();
      }
    })
    .onEnd((e) => {
      const go = Math.abs(x.value) > SWIPE_AT || Math.abs(e.velocityX) > 900;
      armed.value = 0;
      if (go) runOnJS(release)(x.value > 0 || (Math.abs(x.value) <= SWIPE_AT && e.velocityX > 0) ? 1 : -1);
      else x.value = withSpring(0, springs.snappy);
    });

  const card = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { rotate: `${interpolate(x.value, [-width, width], [-8, 8])}deg` },
    ],
  }));
  const addTag = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [20, SWIPE_AT], [0, 1], "clamp") }));
  const laterTag = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-SWIPE_AT, -20], [1, 0], "clamp") }));

  return (
    <GestureDetector gesture={pan}>
      {/* The zoom-in and the swipe both animate transform: keep them on
          separate views so neither overwrites the other. */}
      <Animated.View entering={cardEnter} style={styles.flex}>
        <Animated.View style={[styles.flex, card]}>
          {children}
          <Animated.View
            pointerEvents="none"
            style={[styles.tag, styles.tagLeft, { backgroundColor: colors.accent }, addTag]}
          >
            <Text style={[typography.bodyStrong, { color: colors.onAccent }]}>Add</Text>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[styles.tag, styles.tagRight, { backgroundColor: colors.surfaceHigh }, laterTag]}
          >
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Later</Text>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** List mode: tick rows, then add (auto-categorised) or ignore them together. */
function ReviewList({
  queue,
  busy,
  onAdd,
  onIgnore,
}: {
  queue: RawMessage[];
  busy: boolean;
  onAdd: (msgs: RawMessage[]) => void;
  onIgnore: (msgs: RawMessage[]) => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const ownName = useAutomationStore((s) => s.ownName);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const picked = queue.filter((m) => selected.has(m.id));
  const all = picked.length === queue.length && queue.length > 0;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const act = (fn: (msgs: RawMessage[]) => void) => {
    fn(picked);
    setSelected(new Set());
  };

  return (
    <Animated.View entering={FadeIn.duration(180)} style={styles.flex}>
      <PressScale
        accessibilityRole="button"
        onPress={() => setSelected(all ? new Set() : new Set(queue.map((m) => m.id)))}
        haptic="select"
        style={styles.selectAll}
      >
        <AppIcon
          name={all ? "CheckCircle" : "Circle"}
          size={22}
          color={all ? colors.accent : colors.textTertiary}
          weight={all ? "fill" : "regular"}
        />
        <Text style={[typography.bodyStrong, { color: colors.text }]}>
          {all ? "Deselect all" : `Select all ${queue.length}`}
        </Text>
      </PressScale>
      <FlatList
        data={queue}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const p = parsedFromMessage(item);
          const on = selected.has(item.id);
          return (
            <PressScale
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(item.id)}
              haptic="select"
              scaleTo={0.985}
              style={[styles.listRow, { backgroundColor: on ? colors.accentSoft : colors.surface }]}
            >
              <AppIcon
                name={on ? "CheckCircle" : "Circle"}
                size={22}
                color={on ? colors.accent : colors.textTertiary}
                weight={on ? "fill" : "regular"}
              />
              <View style={styles.flex}>
                <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
                  {displayMerchant(p?.merchant) || item.sender}
                </Text>
                <Text style={[typography.footnote, { color: colors.textSecondary }]} numberOfLines={1}>
                  {formatShortDate(resolveOccurredAt(p?.occurredAt, item.receivedAt))}
                  {isSelfTransfer(p, ownName) ? (
                    <Text style={{ color: colors.caution }}> · Own transfer?</Text>
                  ) : null}
                </Text>
              </View>
              <Text
                style={[
                  typography.headline,
                  tabularNums,
                  { color: p?.type === "CREDIT" ? colors.positive : colors.text },
                ]}
              >
                {p?.amount ? `${p.type === "CREDIT" ? "+" : ""}${formatAmount(p.amount)}` : "?"}
              </Text>
            </PressScale>
          );
        }}
      />
      <View style={[styles.actions, { paddingBottom: insets.bottom + 12 }]}>
        <PressScale
          accessibilityRole="button"
          onPress={() => act(onIgnore)}
          disabled={busy || !picked.length}
          haptic={null}
          style={[styles.pill, styles.flex, { backgroundColor: colors.surface, opacity: picked.length ? 1 : 0.5 }]}
        >
          <Text style={[typography.bodyStrong, { color: colors.text }]}>Ignore {picked.length || ""}</Text>
        </PressScale>
        <PressScale
          accessibilityRole="button"
          onPress={() => act(onAdd)}
          disabled={busy || !picked.length}
          haptic={null}
          style={[styles.pill, styles.flex, { backgroundColor: colors.accent, opacity: picked.length ? 1 : 0.5 }]}
        >
          <Text style={[typography.bodyStrong, { color: colors.onAccent }]}>Add {picked.length || ""}</Text>
        </PressScale>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  titleWrap: { alignItems: "center" },
  roundBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  track: { height: 3, marginHorizontal: 20, borderRadius: 2, overflow: "hidden", marginBottom: 14 },
  fill: { height: 3, borderRadius: 2 },
  stack: { flex: 1, paddingHorizontal: 16 },
  peek: {
    position: "absolute",
    left: 32,
    right: 32,
    bottom: -10,
    top: 20,
    borderRadius: 28,
    opacity: 0.5,
  },
  tag: { position: "absolute", top: 20, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  tagLeft: { left: 20 },
  tagRight: { right: 20 },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  textBtn: { paddingHorizontal: 14, paddingVertical: 14 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 26,
  },
  addBtn: { flex: 1 },
  selectAll: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 28, paddingVertical: 10 },
  listContent: { paddingHorizontal: 16, gap: 8, paddingBottom: 16 },
  listRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16 },
});
