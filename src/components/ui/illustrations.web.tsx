import type { Tool } from "@/lib/registry";
import { iconFor } from "@/components/ui/icons";

const box = "rounded-lg border border-border bg-card";

function Arrow({ dir = "→" }: { dir?: string }) {
  return <span className="font-mono text-lg text-muted-foreground">{dir}</span>;
}

function Size({ from, to, vertical = false }: { from: string; to: string; vertical?: boolean }) {
  return (
    <div className={`flex items-center gap-3 font-mono text-[13px] ${vertical ? "flex-col gap-1" : ""}`}>
      <span className={`${box} px-2 py-1 text-muted-foreground line-through decoration-border`}>{from}</span>
      <Arrow dir={vertical ? "↓" : "→"} />
      <span className={`${box} bg-muted px-2 py-1 font-medium text-foreground`}>{to}</span>
    </div>
  );
}

function Pages({ labels, end }: { labels: string[]; end?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 font-mono text-xs">
      {labels.map((l, i) => (
        <span key={i} className="flex items-center gap-2">
          {i > 0 && <span className="text-muted-foreground">+</span>}
          <span className={`${box} flex h-12 w-9 items-start justify-start p-1 text-muted-foreground`}>{l}</span>
        </span>
      ))}
      {end}
    </div>
  );
}

export function Illustration({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "image-compress":
      return <Size from="4.2MB" to="980K" />;
    case "pdf-compress":
      return <Size from="12.4 MB" to="3.2 MB" vertical />;
    case "pdf-merge":
      return (
        <Pages
          labels={["1", "2", "3"]}
          end={
            <>
              <Arrow />
              <span className={`${box} flex h-14 w-11 items-center justify-center bg-muted font-mono text-[10px] font-medium text-foreground`}>PDF</span>
            </>
          }
        />
      );
    case "pdf-studio":
      return <Pages labels={["1", "2", "3"]} end={<span className="ml-1 text-[22px] text-muted-foreground">↻</span>} />;
    case "csv-studio":
      return (
        <div className={`${box} grid grid-cols-4 overflow-hidden font-mono text-[9px] text-muted-foreground`}>
          {["id", "name", "city", "qty", "1", "Ada", "Paris", "12", "2", "Lin", "Oslo", "8", "3", "Mo", "Rome", "21"].map((c, i) => (
            <span key={i} className={`px-1.5 py-0.5 ${i < 4 ? "border-b border-border bg-muted text-foreground font-medium" : ""} ${i % 4 !== 3 ? "border-r border-border" : ""}`}>
              {c}
            </span>
          ))}
        </div>
      );
    case "json-studio":
    case "json-formatter":
      return (
        <div className={`${box} px-3 py-2 text-[11px] leading-snug text-muted-foreground`}>
          {"{"}
          <div className="pl-3">
            <span className="rounded bg-muted px-1 text-foreground font-medium">&quot;tool&quot;</span>: &quot;json&quot;,
          </div>
          <div className="pl-3">&quot;local&quot;: true</div>
          {"}"}
        </div>
      );
    case "regex-tester":
      return (
        <div className="flex flex-col gap-1.5 font-mono text-[11px]">
          <span className="self-start rounded-md bg-primary px-1.5 py-0.5 text-primary-foreground">/\d{"{4}"}-\d{"{2}"}/g</span>
          <span className="text-muted-foreground">
            due <mark className="rounded bg-muted px-1 text-foreground">2025-03</mark> or <mark className="rounded bg-muted px-1 text-foreground">2025-04</mark>
          </span>
        </div>
      );
    case "diff-checker":
      return (
        <div className={`${box} w-40 overflow-hidden font-mono text-[10px] leading-[18px] text-muted-foreground`}>
          <div className="bg-destructive/15 px-1.5 text-destructive">− color: red;</div>
          <div className="bg-muted px-1.5 text-foreground">+ color: ink;</div>
          <div className="px-1.5">&nbsp; margin: 0;</div>
        </div>
      );
    case "markdown-editor":
      return (
        <div className="flex items-center gap-3 text-[11px]">
          <div className={`${box} px-2 py-1.5 text-muted-foreground`}>
            <div># Title</div>
            <div>**bold** _it_</div>
          </div>
          <Arrow />
          <div className={`${box} px-2 py-1.5 font-sans`}>
            <div className="text-sm font-semibold text-foreground">Title</div>
            <div className="text-muted-foreground">
              <b>bold</b> <i>it</i>
            </div>
          </div>
        </div>
      );
    case "color-tools":
      return (
        <div className={`${box} flex items-center gap-3 p-2 font-mono text-[10px] text-muted-foreground`}>
          <span className="size-12 rounded border border-border bg-[var(--p-sun)]" />
          <span className="flex flex-col gap-0.5">
            <span>#FF8FC7</span>
            <span>rgb(255 143 199)</span>
            <span>oklch(79% .14 350)</span>
          </span>
        </div>
      );
    case "gradient-generator":
      return <span className="h-20 w-36 rounded-lg border border-border bg-[linear-gradient(120deg,var(--p-mon),var(--p-wed),var(--p-fri))]" />;
    case "invoice-generator":
      return (
        <div className={`${box} w-32 p-2 font-mono text-[10px] text-muted-foreground`}>
          <div className="flex justify-between">
            <span>Invoice</span>
            <span>#001</span>
          </div>
          <div className="my-1.5 h-px bg-border" />
          <div className="text-right text-[15px] font-semibold text-foreground">$3,480</div>
        </div>
      );
    case "audio-inspector":
    case "waveform-viewer":
      return (
        <div className="flex h-16 items-center gap-[3px]">
          {[18, 34, 52, 28, 60, 40, 22, 48, 64, 30, 44, 20, 38, 56, 26, 14].map((h, i) => (
            <span key={i} className="w-[5px] rounded-full bg-muted-foreground/40" style={{ height: h }} />
          ))}
        </div>
      );
    case "social-image-maker":
      return (
        <div className="flex items-end gap-2 font-mono text-[10px] text-muted-foreground">
          <span className={`${box} grid size-12 place-items-center bg-muted font-medium text-foreground`}>1:1</span>
          <span className={`${box} grid h-16 w-9 place-items-center`}>9:16</span>
          <span className={`${box} grid h-9 w-16 place-items-center`}>16:9</span>
        </div>
      );
    case "video-frames":
      return (
        <div className="flex gap-1 rounded-lg bg-primary p-1.5">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-9 w-11 rounded-sm ${i === 2 ? "bg-background" : "bg-background/25"}`} />
          ))}
        </div>
      );
    default: {
      const Icon = iconFor(tool.icon);
      return (
        <span className="flex size-20 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
          <Icon className="size-9" strokeWidth={1.75} />
        </span>
      );
    }
  }
}
