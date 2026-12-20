"use client";

import { createContext, useContext } from "react";

export type Shell = {
  openSearch: () => void;
  openSettings: () => void;
  openFiles: (files: File[]) => void;
  pickFiles: () => void;
  pasteFromClipboard: () => void;
  openNav: () => void;
  toggleSidebar: () => void;
  sidebarHidden: boolean;
};

export const ShellContext = createContext<Shell | null>(null);

export const useShell = () => {
  const s = useContext(ShellContext);
  if (!s) throw new Error("useShell outside ShellProvider");
  return s;
};
