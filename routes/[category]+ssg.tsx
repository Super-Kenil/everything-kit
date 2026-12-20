import { useParams } from "one";
import { CategoryScreen } from "@/components/screens/CategoryScreen";
import { categories } from "@/lib/registry";

export const sitemap = { priority: 0.8, changefreq: "weekly" } as const;

export async function generateStaticParams() {
  return categories.map((c) => ({ category: c.slug }));
}

export default function CategoryRoute() {
  const { category = "" } = useParams<{ category?: string }>();
  return <CategoryScreen category={category} />;
}
