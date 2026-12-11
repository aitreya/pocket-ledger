import { Tabs } from "expo-router";
import { AppIcon } from "@/components/AppIcon";
import { TabBar } from "@/components/TabBar";
import { useReviewStore } from "@/store/reviewStore";

export default function TabsLayout() {
  const pendingCount = useReviewStore((s) => s.pendingCount);
  const badge = pendingCount > 0 ? (pendingCount > 99 ? "99+" : pendingCount) : undefined;

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarBadge: badge,
          tabBarIcon: ({ color, focused }) => (
            <AppIcon name="SquaresFour" color={color} size={24} weight={focused ? "fill" : "regular"} />
          ),
        }}
      />
      <Tabs.Screen
        name="ledger"
        options={{
          title: "Ledger",
          tabBarIcon: ({ color, focused }) => (
            <AppIcon name="Scroll" color={color} size={24} weight={focused ? "fill" : "regular"} />
          ),
        }}
      />
      <Tabs.Screen
        name="split"
        options={{
          title: "Split",
          tabBarIcon: ({ color, focused }) => (
            <AppIcon name="Users" color={color} size={24} weight={focused ? "fill" : "regular"} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color, focused }) => (
            <AppIcon name="Gear" color={color} size={24} weight={focused ? "fill" : "regular"} />
          ),
        }}
      />
    </Tabs>
  );
}
