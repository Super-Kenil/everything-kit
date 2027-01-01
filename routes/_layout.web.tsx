import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "../src/styles/globals.web.css";
import { Slot } from "one";
import { AppShell } from "@/components/shell/AppShell";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { JsonLd } from "@/components/seo/JsonLd";
import { site } from "@/lib/site";
import { ogImageAlt, ogImageUrl, siteJsonLd, twitterCreator } from "@/lib/seo";

const themeScript = `(function(){try{var r=localStorage.getItem("ek:theme");var p=r?JSON.parse(r):"system";var d=p==="dark"||(p!=="light"&&window.matchMedia("(prefers-color-scheme:dark)").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light")}catch(e){}})();`;
const pwaPromptScript = `(function(){window.addEventListener("beforeinstallprompt",function(e){if(window.__ekPwaReady)return;e.preventDefault();window.__ekDeferredInstallPrompt=e});window.addEventListener("appinstalled",function(){window.__ekDeferredInstallPrompt=null})})();`;

export default function RootLayout() {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="application-name" content={site.name} />
        <meta property="og:site_name" content={site.name} />
        <meta property="og:locale" content="en_US" />
        <meta property="og:image" content={ogImageUrl} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={ogImageAlt} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={ogImageUrl} />
        <meta name="twitter:image:alt" content={ogImageAlt} />
        {twitterCreator && <meta name="twitter:creator" content={twitterCreator} />}
        <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#0a0a0a" media="(prefers-color-scheme: dark)" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content={site.name} />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" href="/icons/favicon-32x32.png" type="image/png" sizes="32x32" />
        <link rel="icon" href="/icons/favicon-16x16.png" type="image/png" sizes="16x16" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" sizes="180x180" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <JsonLd data={siteJsonLd()} />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: pwaPromptScript }} />
      </head>
      <body className="antialiased">
        <GoogleAnalytics />
        <AppShell>
          <Slot />
        </AppShell>
      </body>
    </html>
  );
}
