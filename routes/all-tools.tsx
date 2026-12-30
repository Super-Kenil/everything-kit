import { AllToolsScreen } from "@/components/screens/AllToolsScreen";

export const sitemap = { priority: 0.9, changefreq: "weekly" } as const;

export default function AllToolsRoute() {
  return <AllToolsScreen />;
}
