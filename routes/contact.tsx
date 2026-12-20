import { ContactScreen } from "@/components/screens/ContactScreen";

export const sitemap = { priority: 0.3, changefreq: "yearly" } as const;

export default function ContactRoute() {
  return <ContactScreen />;
}
