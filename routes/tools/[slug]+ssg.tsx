import { useParams } from "one";
import { ToolScreen } from "@/components/screens/ToolScreen";
import { tools } from "@/lib/registry";

export const sitemap = { priority: 0.7, changefreq: "monthly" } as const;

export async function generateStaticParams() {
  return tools.map((t) => ({ slug: t.slug }));
}

export default function ToolRoute() {
  const { slug = "" } = useParams<{ slug?: string }>();
  return <ToolScreen slug={slug} />;
}
