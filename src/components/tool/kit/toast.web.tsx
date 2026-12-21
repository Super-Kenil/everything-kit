"use client";

import { Toaster as ShadcnToaster, toast as uiToast } from "@/components/ui/toast";

export type ToastTone = "info" | "success" | "error";

export function toast(message: string, tone: ToastTone = "info", durationMs = 2400) {
  if (tone === "success") return uiToast.success(message, { duration: durationMs });
  if (tone === "error") return uiToast.error(message, { duration: durationMs });
  return uiToast(message, { duration: durationMs });
}

export function ToastHost() {
  return <ShadcnToaster />;
}

export const Toaster = ToastHost;
