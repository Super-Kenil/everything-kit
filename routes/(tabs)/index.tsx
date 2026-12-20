import { HomeScreen } from "@/components/screens/HomeScreen";

export const sitemap = { priority: 1, changefreq: "weekly" } as const;

export default function IndexRoute() {
  return <HomeScreen />;
}
