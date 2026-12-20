import { useId } from "react";
import { Briefcase, Braces, Calculator, Database, FileText, Film, FolderOpen, Image as ImageIcon, Megaphone, Palette, ShieldCheck, Type, Wrench, type LucideIcon } from "lucide-react";
import { getToolIcon } from "@/data/tool-icons";

const catIcons: Record<string, LucideIcon> = {
  image: ImageIcon,
  "file-text": FileText,
  database: Database,
  braces: Braces,
  type: Type,
  palette: Palette,
  "folder-open": FolderOpen,
  calculator: Calculator,
  briefcase: Briefcase,
  megaphone: Megaphone,
  "shield-check": ShieldCheck,
  film: Film,
  wrench: Wrench,
};

export const iconFor = (name: string): LucideIcon => catIcons[name] ?? getToolIcon(name);

type Size = "xs" | "sm" | "md" | "lg" | "xl";

const sizes: Record<Size, string> = {
  xs: "size-4",
  sm: "size-4",
  md: "size-4",
  lg: "size-5",
  xl: "size-8",
};

export function CatIcon({
  icon,
  size = "md",
  className = "",
}: {
  cat?: string;
  icon: string;
  size?: Size;
  className?: string;
}) {
  const Icon = iconFor(icon);
  return (
    <Icon
      aria-hidden="true"
      strokeWidth={1.75}
      className={`shrink-0 text-muted-foreground ${sizes[size]} ${className}`}
    />
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  const clipId = useId();
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 512 512" aria-hidden="true" className="size-6 shrink-0 rounded-md" fill="none">
        <defs>
          <clipPath id={clipId}>
            <path d="M512.00,256.00 C512.00,491.32 491.32,512.00 256.00,512.00 C20.68,512.00 0.00,491.32 0.00,256.00 C0.00,20.68 20.68,0.00 256.00,0.00 C491.32,0.00 512.00,20.68 512.00,256.00Z" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <rect width="512" height="512" fill="var(--logo-bg)" />
          <line x1="170" y1="300" x2="907.2" y2="816.2" stroke="var(--logo-fg)" strokeWidth="96" strokeLinecap="round" />
          <line x1="330" y1="170" x2="1067.2" y2="686.2" stroke="var(--logo-fg)" strokeWidth="96" strokeLinecap="round" />
        </g>
      </svg>
      {!compact && <span className="text-sm leading-none font-semibold tracking-tight text-foreground">Everything Kit</span>}
    </span>
  );
}
