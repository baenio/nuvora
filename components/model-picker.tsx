"use client";

import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MODEL_OPTIONS, type ModelTask } from "@/lib/models";
import { cn } from "@/lib/utils";

export function ModelPicker({
  task,
  value,
  onChange,
  label,
  id,
  compact = false,
  className,
}: {
  task: ModelTask;
  value: string;
  onChange: (value: string) => void;
  label: string;
  id?: string;
  compact?: boolean;
  className?: string;
}) {
  const options = MODEL_OPTIONS[task];

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
      <Select
        value={value}
        onValueChange={(next) => {
          if (typeof next === "string") {
            onChange(next);
          }
        }}
        items={options.map((option) => ({ label: option.label, value: option.id }))}
      >
        <SelectTrigger
          id={id}
          aria-label={label}
          className={cn("w-full min-w-0", compact ? "h-8 text-[11px]" : "h-9 text-sm")}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          align="start"
          alignItemWithTrigger={false}
          className="!w-80 max-w-[calc(100vw-2rem)]"
        >
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id} className="items-start py-2">
              <div className="flex w-full min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{option.label}</span>
                    {option.free ? (
                      <Badge
                        variant="secondary"
                        className="h-4 shrink-0 border-emerald-500/20 bg-emerald-500/10 px-1.5 text-[9px] text-emerald-700 dark:text-emerald-300"
                      >
                        Gratis
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
                    {option.info}
                  </p>
                </div>
                {option.free ? null : (
                  <span className="shrink-0 pt-0.5 text-right text-[10px] leading-relaxed text-muted-foreground">
                    {option.price}
                  </span>
                )}
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
