"use client";

import React, { isValidElement, useMemo, type ReactNode } from "react";
import {
  Select as ShadcnSelect,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ParsedSelectOption = { value: string; label: string; disabled?: boolean; group?: string };

function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return "";
}

function parseSelectChildren(children: ReactNode) {
  const items: { value: string; label: string; disabled?: boolean }[] = [];
  const groups: { label: string | null; options: ParsedSelectOption[] }[] = [];
  const pushOption = (opt: ParsedSelectOption, groupLabel: string | null) => {
    items.push({ value: opt.value, label: opt.label, disabled: opt.disabled });
    const last = groups[groups.length - 1];
    if (last && last.label === groupLabel) {
      last.options.push(opt);
    } else {
      groups.push({ label: groupLabel, options: [opt] });
    }
  };

  for (const child of React.Children.toArray(children)) {
    if (!isValidElement(child)) continue;
    if (child.type === "option") {
      const p = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      const label = nodeText(p.children);
      const val = p.value !== undefined ? String(p.value) : label;
      pushOption({ value: val, label, disabled: p.disabled }, null);
    } else if (child.type === "optgroup") {
      const gp = child.props as React.OptgroupHTMLAttributes<HTMLOptGroupElement>;
      const gLabel = gp.label ?? "";
      for (const sub of React.Children.toArray(gp.children)) {
        if (!isValidElement(sub) || sub.type !== "option") continue;
        const sp = sub.props as React.OptionHTMLAttributes<HTMLOptionElement>;
        const label = nodeText(sp.children);
        const val = sp.value !== undefined ? String(sp.value) : label;
        pushOption({ value: val, label, disabled: Boolean(gp.disabled || sp.disabled), group: gLabel }, gLabel);
      }
    }
  }
  return { items, groups };
}

export function Select({
  className,
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  id,
  name,
  required,
  "aria-label": ariaLabel,
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const { items, groups } = useMemo(() => parseSelectChildren(children), [children]);
  const normalizedValue =
    value !== undefined && value !== null ? String(value) : undefined;
  const normalizedDefault =
    defaultValue !== undefined && defaultValue !== null ? String(defaultValue) : undefined;

  return (
    <ShadcnSelect
      items={items}
      value={normalizedValue}
      defaultValue={normalizedDefault}
      disabled={disabled}
      name={name}
      required={required}
      onValueChange={(next) => {
        if (next === null) return;
        onChange?.({
          target: { value: next },
          currentTarget: { value: next },
        } as React.ChangeEvent<HTMLSelectElement>);
      }}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectList>
          {groups.map((grp, gi) =>
            grp.label !== null ? (
              <SelectGroup key={`${grp.label}-${gi}`}>
                <SelectGroupLabel>{grp.label}</SelectGroupLabel>
                {grp.options.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} label={opt.label} disabled={opt.disabled}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ) : (
              grp.options.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} label={opt.label} disabled={opt.disabled}>
                  {opt.label}
                </SelectItem>
              ))
            )
          )}
        </SelectList>
      </SelectContent>
    </ShadcnSelect>
  );
}
