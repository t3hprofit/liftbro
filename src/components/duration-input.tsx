"use client";

import { Input } from "@/components/ui/input";
import type { DurationParts } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Two number-pad boxes, "__ min  __ sec". Phones' number pad has no colon,
 * so one box would force typing 3600 for an hour of yoga.
 */
export function DurationInput({
  id,
  label,
  value,
  onChange,
  invalid,
  className,
}: {
  /** Put on the minutes box so a <label htmlFor> focuses it. */
  id?: string;
  /** e.g. "Time" → aria-labels "Time minutes" / "Time seconds". */
  label: string;
  value: DurationParts;
  onChange: (next: DurationParts) => void;
  invalid?: boolean;
  className?: string;
}) {
  const box = (part: keyof DurationParts, unit: string, name: string) => (
    <div className="relative min-w-0 flex-1">
      <Input
        id={part === "min" ? id : undefined}
        inputMode="numeric"
        placeholder="0"
        aria-label={`${label} ${name}`}
        aria-invalid={invalid || undefined}
        value={value[part]}
        onChange={(e) => onChange({ ...value, [part]: e.target.value })}
        className="pr-9 tabular-nums"
      />
      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">
        {unit}
      </span>
    </div>
  );
  return (
    <div className={cn("flex gap-1.5", className)}>
      {box("min", "min", "minutes")}
      {box("sec", "sec", "seconds")}
    </div>
  );
}
