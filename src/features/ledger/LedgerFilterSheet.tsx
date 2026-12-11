import { ScrollView, StyleSheet, View } from "react-native";
import { BottomSheet } from "@/components/BottomSheet";
import { Button } from "@/components/Button";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Chip } from "@/components/Chip";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { accountDisplayName } from "@/lib/account";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme";
import type { Account, Category, Tag } from "@/types";

interface Props {
  visible: boolean;
  onClose: () => void;
  categories: Category[];
  accounts: Account[];
  tags: Tag[];
  categoryId: string | null;
  accountId: string | null;
  tagId: string | null;
  onCategory: (id: string | null) => void;
  onAccount: (id: string | null) => void;
  onTag: (id: string | null) => void;
}

/**
 * Every Ledger filter in one sheet: category tiles, account chips, tag chips.
 * Choices apply immediately (tap again to clear), so the list updates behind
 * the sheet; "Done" just closes it.
 */
export function LedgerFilterSheet({
  visible,
  onClose,
  categories,
  accounts,
  tags,
  categoryId,
  accountId,
  tagId,
  onCategory,
  onAccount,
  onTag,
}: Props) {
  const { colors, typography } = useTheme();
  const anyActive = categoryId !== null || accountId !== null || tagId !== null;
  const toggle = (current: string | null, id: string, set: (v: string | null) => void) => {
    haptics.select();
    set(current === id ? null : id);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Filter">
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <Text style={[typography.footnote, { color: colors.textSecondary }]}>Category</Text>
        <View style={styles.grid}>
          {categories.map((c) => {
            const selected = categoryId === c.id;
            return (
              <PressScale
                key={c.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={c.name}
                onPress={() => toggle(categoryId, c.id, onCategory)}
                scaleTo={0.94}
                style={[styles.tile, selected && { backgroundColor: colors.accentSoft }]}
              >
                <CategoryIcon color={c.color} icon={c.icon} size={40} />
                <Text
                  numberOfLines={1}
                  style={[typography.caption, { color: selected ? colors.text : colors.textSecondary }]}
                >
                  {c.name}
                </Text>
              </PressScale>
            );
          })}
        </View>

        {accounts.length > 0 ? (
          <>
            <Text style={[typography.footnote, { color: colors.textSecondary }]}>Account</Text>
            <View style={styles.chips}>
              {accounts.map((a) => (
                <Chip
                  key={a.id}
                  label={accountDisplayName(a)}
                  selected={accountId === a.id}
                  onPress={() => toggle(accountId, a.id, onAccount)}
                />
              ))}
            </View>
          </>
        ) : null}

        {tags.length > 0 ? (
          <>
            <Text style={[typography.footnote, { color: colors.textSecondary }]}>Tag</Text>
            <View style={styles.chips}>
              {tags.map((t) => (
                <Chip
                  key={t.id}
                  label={t.name}
                  selected={tagId === t.id}
                  onPress={() => toggle(tagId, t.id, onTag)}
                />
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        {anyActive ? (
          <Button
            label="Clear all"
            variant="plain"
            style={styles.flex}
            onPress={() => {
              haptics.select();
              onCategory(null);
              onAccount(null);
              onTag(null);
            }}
          />
        ) : null}
        <Button label="Done" style={styles.flex} onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 460 },
  body: { gap: 12, paddingBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  tile: {
    width: "25%",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 14,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  footer: { flexDirection: "row", gap: 12, paddingTop: 8 },
  flex: { flex: 1 },
});
