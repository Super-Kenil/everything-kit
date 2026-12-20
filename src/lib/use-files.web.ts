"use client";

import { useEffect, useRef } from "react";
import { takePendingFiles } from "@/lib/files";

type Target = (files: File[]) => void;
let target: Target | null = null;

export const getFileTarget = () => target;

export function useIncomingFiles(onFiles: Target) {
  const ref = useRef(onFiles);
  useEffect(() => {
    ref.current = onFiles;
  });
  useEffect(() => {
    const fn: Target = (f) => ref.current(f);
    target = fn;
    const pending = takePendingFiles();
    if (pending.length) fn(pending);
    return () => {
      if (target === fn) target = null;
    };
  }, []);
}
