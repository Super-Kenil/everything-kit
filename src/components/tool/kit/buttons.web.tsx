"use client";

import type React from "react";
import { isValidElement, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  Tooltip as ShadcnTooltip,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { copyText } from "@/lib/design/helpers";
import { cn } from "@/lib/utils";
import { formatShortcut, useIsMac } from "./hooks";
import { toast } from "./toast";

export interface ButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color" | "onClick"> {
  variant?: "primary" | "secondary" | "subtle" | "ghost" | "danger";
  size?: "xs" | "sm" | "md" | "lg";
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  iconRight?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  loading?: boolean;
  shortcut?: string;
  tooltip?: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => unknown;
}

const BUTTON_VARIANT_MAP = {
  primary: "default",
  secondary: "outline",
  subtle: "secondary",
  ghost: "ghost",
  danger: "destructive",
} as const;

const BUTTON_SIZE_MAP = {
  xs: "xs",
  sm: "sm",
  md: "default",
  lg: "lg",
} as const;

export function Button({
  variant = "secondary",
  size = "sm",
  icon: Icon,
  iconRight: IconRight,
  loading,
  shortcut,
  tooltip,
  className,
  children,
  disabled,
  type = "button",
  title,
  ...rest
}: ButtonProps) {
  const button = (
    <ShadcnButton
      type={type}
      variant={BUTTON_VARIANT_MAP[variant]}
      size={BUTTON_SIZE_MAP[size]}
      title={tooltip ? undefined : title}
      disabled={disabled || loading}
      className={className}
      {...(rest as React.ComponentProps<typeof ShadcnButton>)}
    >
      {loading ? (
        <Loader2 className={cn("shrink-0 animate-spin", size === "xs" ? "size-3.5" : "size-4")} aria-hidden="true" />
      ) : (
        Icon && <Icon className={cn("shrink-0", size === "xs" ? "size-3.5" : "size-4")} strokeWidth={2} />
      )}
      {children !== undefined && children !== null && children !== false && <span>{children}</span>}
      {IconRight && <IconRight className={cn("shrink-0", size === "xs" ? "size-3.5" : "size-4")} strokeWidth={2} />}
      {shortcut && <Kbd combo={shortcut} />}
    </ShadcnButton>
  );

  if (tooltip) {
    return (
      <Tooltip label={tooltip} shortcut={shortcut}>
        {button}
      </Tooltip>
    );
  }
  return button;
}

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color" | "onClick"> {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  size?: "xs" | "sm" | "md";
  variant?: "ghost" | "secondary";
  active?: boolean;
  shortcut?: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => unknown;
}

export function IconButton({
  icon: Icon,
  label,
  size = "sm",
  variant = "ghost",
  active,
  shortcut,
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <ShadcnButton
      type={type}
      aria-label={label}
      aria-pressed={active !== undefined ? active : undefined}
      title={shortcut ? `${label} (${shortcut.toUpperCase()})` : label}
      variant={active ? "secondary" : variant === "secondary" ? "outline" : "ghost"}
      size={size === "xs" ? "icon-xs" : size === "sm" ? "icon-sm" : "icon"}
      className={cn(active && "bg-accent text-accent-foreground", className)}
      {...(rest as React.ComponentProps<typeof ShadcnButton>)}
    >
      <Icon className={size === "xs" ? "size-3.5" : "size-4"} strokeWidth={2} aria-hidden="true" />
    </ShadcnButton>
  );
}

export function RailButton({
  icon: Icon,
  label,
  active,
  onClick,
  shortcut,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  active?: boolean;
  onClick: () => void;
  shortcut?: string;
}) {
  return (
    <ShadcnButton
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut.toUpperCase()})` : label}
      variant={active ? "secondary" : "ghost"}
      size="icon"
      className={cn("size-10 shrink-0", active && "bg-accent text-accent-foreground")}
    >
      <Icon className="size-[19px]" strokeWidth={2} aria-hidden="true" />
    </ShadcnButton>
  );
}

export function Kbd({ combo, className }: { combo: string; className?: string }) {
  const mac = useIsMac();
  const keys = formatShortcut(combo, mac);
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={keys.join(" ")}>
      {keys.map((k, idx) => (
        <kbd
          key={idx}
          className="min-w-[22px] rounded border border-border bg-muted px-1.5 py-0.5 text-center font-mono text-[11px] leading-none text-muted-foreground"
        >
          {k}
        </kbd>
      ))}
    </span>
  );
}

export function Tooltip({
  label,
  shortcut,
  side = "top",
  children,
  disabled,
}: {
  label: string;
  shortcut?: string;
  side?: "top" | "bottom" | "left" | "right";
  children: React.ReactElement;
  disabled?: boolean;
}) {
  if (!isValidElement(children) || disabled) return children;
  return (
    <ShadcnTooltip shortcut={shortcut} disabled={disabled}>
      <TooltipTrigger render={children} />
      <TooltipContent side={side}>
        <span>{label}</span>
        {shortcut && <TooltipShortcut />}
      </TooltipContent>
    </ShadcnTooltip>
  );
}

export function CopyButton({
  text,
  label = "Copy",
  iconOnly,
  size = "sm",
  variant = "secondary",
  disabled,
  className,
}: {
  text: string | (() => string);
  label?: string;
  iconOnly?: boolean;
  size?: "xs" | "sm" | "md";
  variant?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    const val = typeof text === "function" ? text() : text;
    if (await copyText(val)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
      toast("Copied to clipboard");
    } else {
      toast("Clipboard access was blocked by the browser", "error");
    }
  };

  if (iconOnly) {
    return (
      <IconButton
        icon={copied ? Check : Copy}
        label={label}
        onClick={onCopy}
        size={size}
        disabled={disabled}
        className={className}
      />
    );
  }

  return (
    <Button
      icon={copied ? Check : Copy}
      onClick={onCopy}
      size={size}
      variant={variant}
      disabled={disabled}
      className={className}
    >
      {label}
    </Button>
  );
}
