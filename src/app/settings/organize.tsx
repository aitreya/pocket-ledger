import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Screen, SegmentedControl } from "@/components";
import { AccountsPane } from "@/features/organize/AccountsPane";
import { CategoriesPane } from "@/features/organize/CategoriesPane";
import { ProfilesPane } from "@/features/organize/ProfilesPane";
import { TagsPane } from "@/features/organize/TagsPane";

type Tab = "categories" | "tags" | "accounts" | "profiles";
const TABS: { label: string; value: Tab }[] = [
  { label: "Categories", value: "categories" },
  { label: "Tags", value: "tags" },
  { label: "Accounts", value: "accounts" },
  { label: "Profiles", value: "profiles" },
];

/** Categories, tags, accounts and profiles behind one segmented header. */
export default function OrganizeScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const initial = TABS.some((t) => t.value === params.tab) ? (params.tab as Tab) : "categories";
  const [tab, setTab] = useState<Tab>(initial);

  return (
    <Screen edges={[]}>
      <View style={styles.header}>
        <SegmentedControl segments={TABS} value={tab} onChange={setTab} />
      </View>
      <View style={styles.flex}>
        {tab === "categories" ? (
          <CategoriesPane />
        ) : tab === "tags" ? (
          <TagsPane />
        ) : tab === "accounts" ? (
          <AccountsPane />
        ) : (
          <ProfilesPane />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  flex: { flex: 1 },
});
