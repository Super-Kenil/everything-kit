import { Head, usePathname } from "one";
import { site } from "@/lib/site";
import { homeTitle } from "@/lib/seo";

export function HeadInfo({
  title,
  description = site.description,
  url,
  noindex = false,
}: {
  title?: string;
  description?: string;
  url?: string;
  noindex?: boolean;
}) {
  const pathname = usePathname() || "/";
  const path = pathname === "/" ? "/" : pathname.replace(/\/+$/, "") || "/";
  const canonical = url ?? `${site.url}${path}`;
  const fullTitle = title ? `${title} | ${site.name}` : homeTitle;

  return (
    <Head>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content="website" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      {noindex ? (
        <meta name="robots" content="noindex,follow" />
      ) : (
        <>
          <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1" />
          <link rel="canonical" href={canonical} />
          <meta property="og:url" content={canonical} />
        </>
      )}
    </Head>
  );
}
