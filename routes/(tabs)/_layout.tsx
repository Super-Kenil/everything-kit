import { Tabs } from "one";

type TabIconProps = { color: string; size: number; focused: boolean };

function KitIcon({ color, size, focused }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill={focused ? color : "none"}>
      <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />
    </svg>
  );
}

function FavoritesIcon({ color, size, focused }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill={focused ? color : "none"}>
      <path d="M12 2.5 14.9 8.4l6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" />
    </svg>
  );
}

function RecentIcon({ color, size }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 5v5l3.5 2" />
    </svg>
  );
}

function SettingsIcon({ color, size }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="M4 7h16M4 17h16M9 4v6M15 14v6" />
    </svg>
  );
}

export default function TabsNativeLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: "Kit", tabBarIcon: KitIcon }} />
      <Tabs.Screen name="favorites" options={{ title: "Favorites", tabBarIcon: FavoritesIcon }} />
      <Tabs.Screen name="recent" options={{ title: "Recent", tabBarIcon: RecentIcon }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: SettingsIcon }} />
    </Tabs>
  );
}
