"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "./buttons";

export interface ReorderListProps<T> {
  items: T[];
  setItems: (next: T[]) => void;
  render: (item: T, index: number) => ReactNode;
  keyOf: (item: T) => string | number;
  label?: string;
}

export function ReorderList<T>({ items, setItems, render, keyOf, label }: ReorderListProps<T>) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [picked] = next.splice(from, 1);
    next.splice(to, 0, picked);
    setItems(next);
  };

  return (
    <ul
      className="divide-y divide-border overflow-hidden rounded-lg border border-border"
      aria-label={label}
    >
      {items.map((item, idx) => (
        <li
          key={keyOf(item)}
          draggable
          onDragStart={() => setDragIdx(idx)}
          onDragOver={(e) => {
            e.preventDefault();
            setOverIdx(idx);
          }}
          onDragEnd={() => {
            setDragIdx(null);
            setOverIdx(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragIdx !== null) move(dragIdx, idx);
            setDragIdx(null);
            setOverIdx(null);
          }}
          className={cn(
            "flex items-center gap-2 bg-panel/40 px-2 py-2",
            dragIdx === idx && "opacity-40",
            overIdx === idx && dragIdx !== idx && "bg-accent-muted"
          )}
        >
          <GripVertical className="size-4 shrink-0 cursor-grab text-muted" aria-hidden="true" />
          <span className="w-5 shrink-0 text-right text-2xs text-muted tabular-nums">{idx + 1}</span>
          <div className="min-w-0 flex-1">{render(item, idx)}</div>
          <IconButton icon={ArrowUp} label="Move up" size="xs" disabled={idx === 0} onClick={() => move(idx, idx - 1)} />
          <IconButton icon={ArrowDown} label="Move down" size="xs" disabled={idx === items.length - 1} onClick={() => move(idx, idx + 1)} />
          <IconButton
            icon={Trash2}
            label="Remove"
            size="xs"
            onClick={() => setItems(items.filter((_, i) => i !== idx))}
          />
        </li>
      ))}
    </ul>
  );
}
