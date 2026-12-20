import { PrivacyScreen } from "@/components/screens/PrivacyScreen";

export const sitemap = { priority: 0.3, changefreq: "yearly" } as const;

export default function PrivacyRoute() {
  return <PrivacyScreen />;
}
