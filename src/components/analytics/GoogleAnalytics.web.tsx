"use client";

import { useEffect } from "react";
import { site } from "@/lib/site";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID = site.gaMeasurementId;
const SCRIPT_ID = "ek-ga-script";
const PRODUCTION_HOST = new URL(site.url).hostname;

function isTrackingEnabled(): boolean {
  return Boolean(GA_ID) && typeof window !== "undefined" && window.location.hostname === PRODUCTION_HOST;
}

function loadGtag() {
  if (!isTrackingEnabled()) return;

  if (!window.dataLayer) {
    window.dataLayer = [];
  }

  if (!window.gtag) {
    // gtag.js requires the Arguments object rather than an Array in dataLayer.
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    } as Window["gtag"];

    window.gtag?.("js", new Date());
    window.gtag?.("config", GA_ID, {
      allow_ad_personalization_signals: false,
    });
  }

  if (!document.getElementById(SCRIPT_ID)) {
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(script);
  }
}

export function GoogleAnalytics() {
  useEffect(() => {
    if (!isTrackingEnabled()) return;

    let idleId: number | undefined;
    let timeoutId: number | undefined;

    const scheduleIdle = () => {
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(loadGtag, { timeout: 3000 });
      } else {
        timeoutId = window.setTimeout(loadGtag, 1500);
      }
    };

    if (document.readyState === "complete") {
      scheduleIdle();
    } else {
      window.addEventListener("load", scheduleIdle, { once: true });
    }

    return () => {
      window.removeEventListener("load", scheduleIdle);
      if (idleId !== undefined && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  return null;
}
