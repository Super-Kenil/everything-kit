import { useState, type ReactNode } from "react";
import { One } from "one";
import * as UI from "one/ui";

export const uiPalette = {
  bg: "light-dark(#ffffff, #161b22)",
  surface: "light-dark(#f6f8fa, #0d1117)",
  surfaceAlt: "light-dark(#eef2f6, #21262d)",
  border: "light-dark(#e2e8f0, #30363d)",
  text: "light-dark(#0f172a, #f0f6fc)",
  muted: "light-dark(#64748b, #8b949e)",
  accent: "light-dark(#0f766e, #14b8a6)",
  accentBg: "light-dark(#e6f4f1, #132e2c)",
  danger: "light-dark(#dc2626, #f87171)",
  dangerBg: "light-dark(#fef2f2, #2f1517)",
} as const;

export const uiStyles = {
  card: {
    display: "flex",
    flexDirection: "column",
    backgroundColor: uiPalette.bg,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.border,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  subCard: {
    display: "flex",
    flexDirection: "column",
    backgroundColor: uiPalette.surface,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.border,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: uiPalette.text,
  },
  label: {
    fontSize: 12,
    fontWeight: "500",
    color: uiPalette.muted,
  },
  body: {
    fontSize: 14,
    color: uiPalette.text,
  },
  mono: {
    fontSize: 13,
    fontFamily: "monospace",
    color: uiPalette.text,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    margin: 0,
  },
  input: {
    width: "100%",
    minHeight: 42,
    backgroundColor: uiPalette.surface,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.border,
    borderRadius: 10,
    paddingInline: 12,
    paddingBlock: 9,
    fontSize: 14,
    color: uiPalette.text,
  },
  textArea: {
    width: "100%",
    backgroundColor: uiPalette.surface,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.border,
    borderRadius: 10,
    paddingInline: 12,
    paddingBlock: 10,
    fontSize: 14,
    color: uiPalette.text,
    minHeight: 110,
  },
  row: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  between: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  btnPrimary: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 38,
    backgroundColor: uiPalette.accent,
    borderWidth: 0,
    borderStyle: "none",
    paddingInline: 14,
    paddingBlock: 9,
    borderRadius: 9,
    textDecoration: "none",
  },
  btnPrimaryText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
    textDecoration: "none",
  },
  btnSecondary: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 38,
    backgroundColor: uiPalette.surfaceAlt,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.border,
    paddingInline: 12,
    paddingBlock: 8,
    borderRadius: 9,
    textDecoration: "none",
  },
  btnSecondaryText: {
    color: uiPalette.text,
    fontSize: 13,
    fontWeight: "500",
    textDecoration: "none",
  },
  chip: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 34,
    backgroundColor: uiPalette.surface,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.border,
    paddingInline: 10,
    paddingBlock: 6,
    borderRadius: 8,
    textDecoration: "none",
  },
  chipActive: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 34,
    backgroundColor: uiPalette.accentBg,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.accent,
    paddingInline: 10,
    paddingBlock: 6,
    borderRadius: 8,
    textDecoration: "none",
  },
  chipText: {
    fontSize: 12,
    color: uiPalette.muted,
    fontWeight: "500",
    textDecoration: "none",
  },
  chipActiveText: {
    fontSize: 12,
    color: uiPalette.accent,
    fontWeight: "600",
    textDecoration: "none",
  },
  statBox: {
    display: "flex",
    flexDirection: "column",
    backgroundColor: uiPalette.surface,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.border,
    borderRadius: 10,
    paddingInline: 10,
    paddingBlock: 8,
    minWidth: 96,
    flexGrow: 1,
  },
  statValue: {
    fontSize: 16,
    fontWeight: "700",
    color: uiPalette.text,
  },
  statLabel: {
    fontSize: 11,
    color: uiPalette.muted,
  },
  errorBox: {
    backgroundColor: uiPalette.dangerBg,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: uiPalette.danger,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    fontSize: 13,
    color: uiPalette.danger,
  },
} as const;

export function ToolCard({ title, right, children }: { title?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div style={uiStyles.card}>
      {(title || right) && (
        <div style={uiStyles.between}>
          {title ? <span style={uiStyles.sectionTitle}>{title}</span> : <span />}
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

export function FieldBlock({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <div style={uiStyles.between}>
        <span style={uiStyles.label}>{label}</span>
        {hint ? <span style={uiStyles.label}>{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

export function ActionButton({
  label,
  onPress,
  primary,
  disabled,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <UI.Button
      disabled={disabled}
      onClick={() => {
        One.Haptics.selection();
        onPress();
      }}
      style={primary ? uiStyles.btnPrimary : uiStyles.btnSecondary}
    >
      <span style={primary ? uiStyles.btnPrimaryText : uiStyles.btnSecondaryText}>{label}</span>
    </UI.Button>
  );
}

export function CopyShareBar({ text, onClear, extra }: { text: string; onClear?: () => void; extra?: ReactNode }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!text) return;
    One.Clipboard.setString(text);
    One.Haptics.notification("success");
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div style={uiStyles.row}>
      <ActionButton label={copied ? "Copied!" : "Copy"} primary onPress={handleCopy} disabled={!text} />
      <ActionButton
        label="Share"
        disabled={!text}
        onPress={() => {
          if (text) void One.Share.share([{ type: "text", value: text }]).catch(() => {});
        }}
      />
      {onClear && <ActionButton label="Clear" onPress={onClear} />}
      {extra}
    </div>
  );
}

export function SegmentedChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div style={uiStyles.row}>
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <UI.Button
            key={opt.id}
            onClick={() => {
              One.Haptics.selection();
              onChange(opt.id);
            }}
            style={active ? uiStyles.chipActive : uiStyles.chip}
          >
            <span style={active ? uiStyles.chipActiveText : uiStyles.chipText}>{opt.label}</span>
          </UI.Button>
        );
      })}
    </div>
  );
}

export function StatGrid({ items }: { items: { label: string; value: string | number; sub?: string }[] }) {
  return (
    <div style={uiStyles.row}>
      {items.map((item) => (
        <div key={item.label} style={uiStyles.statBox}>
          <div style={uiStyles.statValue}>{String(item.value)}</div>
          <div style={uiStyles.statLabel}>{item.label}</div>
          {item.sub ? <div style={uiStyles.statLabel}>{item.sub}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div style={uiStyles.between}>
      <span style={uiStyles.body}>{label}</span>
      <UI.Switch.Root
        checked={checked}
        onCheckedChange={(v) => {
          One.Haptics.selection();
          onChange(v);
        }}
      >
        <UI.Switch.Thumb />
      </UI.Switch.Root>
    </div>
  );
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (next: number) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={uiStyles.between}>
        <span style={uiStyles.label}>{label}</span>
        <span style={uiStyles.mono}>
          {value}
          {suffix}
        </span>
      </div>
      <div style={uiStyles.row}>
        <ActionButton
          label="-"
          onPress={() => onChange(Math.max(min, Number((value - step).toFixed(4))))}
        />
        <div style={{ flexGrow: 1, minWidth: 140 }}>
          <UI.Slider.Root value={value} min={min} max={max} step={step} onValueChange={onChange}>
            <UI.Slider.Control>
              <UI.Slider.Track>
                <UI.Slider.Indicator />
                <UI.Slider.Thumb />
              </UI.Slider.Track>
            </UI.Slider.Control>
          </UI.Slider.Root>
        </div>
        <ActionButton
          label="+"
          onPress={() => onChange(Math.min(max, Number((value + step).toFixed(4))))}
        />
      </div>
    </div>
  );
}

export function ResultBox({ label, value, mono = false }: { label?: string; value: string; mono?: boolean }) {
  return (
    <div style={uiStyles.subCard}>
      {label ? <span style={uiStyles.label}>{label}</span> : null}
      <pre style={mono ? uiStyles.mono : uiStyles.body}>{value || "—"}</pre>
      {value ? <CopyShareBar text={value} /> : null}
    </div>
  );
}

export function ChevronRightIcon({ color = uiPalette.muted, size = 18 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export function StarIcon({ filled, color = uiPalette.accent, size = 16 }: { filled: boolean; color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill={filled ? color : "none"}>
      <path d="M12 2.5 14.9 8.4l6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" />
    </svg>
  );
}

export function ErrorBanner({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <div style={uiStyles.errorBox}>
      <span style={uiStyles.errorText}>{message}</span>
    </div>
  );
}
