"use client";

import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface GroupedSelectOption {
  key: string;
  label: string;
  isGroupTitle?: boolean;
  isSeparator?: boolean;
}

interface GroupedSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: GroupedSelectOption[];
  /** Names the control for screen readers. */
  label: string;
  className?: string;
}

export function GroupedSelect({
  value,
  onChange,
  options,
  label,
  className,
}: GroupedSelectProps) {
  const selected = options.find((option) => option.key === value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`${label}: ${selected?.label ?? "none"}`}
          className={cn("w-full justify-between", className)}
        >
          <span className="truncate">{selected?.label ?? label}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((option) =>
            option.isSeparator ? (
              <DropdownMenuSeparator key={option.key} />
            ) : option.isGroupTitle ? (
              <DropdownMenuLabel key={option.key}>
                {option.label}
              </DropdownMenuLabel>
            ) : (
              <DropdownMenuRadioItem
                key={option.key}
                value={option.key}
                className="text-sm"
              >
                {option.label}
              </DropdownMenuRadioItem>
            ),
          )}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
