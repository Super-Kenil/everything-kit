import type { OneProjectOptions } from "one";
import { site } from "./src/lib/site";

export default {
  routesDirectory: "routes",
  alias: {
    web: {
      "@napi-rs/canvas": "./src/lib/pdf/canvas-shim.ts",
    },
    native: {
      crypto: "./src/lib/native/crypto-shim.ts",
    },
  },
  app: {
    name: site.name,
    scheme: "everythingkit",
    url: site.url,
    version: "0.1.0",
    icon: "./public/icons/icon-1024.png",
    meta: {
      tagline: site.tagline,
      description: site.description,
    },
  },
  web: {
    defaultRenderMode: "ssg",
    sitemap: {
      baseUrl: site.url,
      exclude: ["/settings", "/favorites", "/recent", "/tools/pptx-to-pdf"],
      changefreq: "monthly",
      priority: 0.5,
    },
  },
  build: {
    securityScan: "error",
  },
  server: {
    host: "0.0.0.0",
  },
  native: {
    public: ["favicon.svg", "logo.svg", "icons/**", "fonts/**"],
    app: {
      android: {
        applicationId: "com.everythingkit.app",
      },
    },
  },
} satisfies OneProjectOptions;
