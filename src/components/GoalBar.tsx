"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface GoalBarProps {
  label: string;
  title: string;
  goal: string;
  hints: string[];
  done?: boolean;
  onRestart?: () => void;
  onExit?: () => void;
}

/** The current goal, with hints revealed one at a time. */
export function GoalBar({
  label,
  title,
  goal,
  hints,
  done = false,
  onRestart,
  onExit,
}: GoalBarProps) {
  const [shown, setShown] = useState(0);

  return (
    <div className="card-chai max-h-40 shrink-0 overflow-y-auto px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-60">
          <p
            className={cn(
              "text-sm font-semibold",
              done && "text-green-700 dark:text-green-400",
            )}
          >
            {done ? "Solved" : label}: {title}
          </p>
          <p className="text-xs text-muted-foreground">{goal}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {!done && shown < hints.length ? (
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => setShown(shown + 1)}
            >
              {shown ? "Next hint" : "Show hint"}
            </Button>
          ) : null}
          {onRestart ? (
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={onRestart}
            >
              Restart
            </Button>
          ) : null}
          {onExit ? (
            <Button variant="outline" size="sm" type="button" onClick={onExit}>
              Exit lesson
            </Button>
          ) : null}
        </div>
      </div>
      {shown > 0 && !done ? (
        <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-xs">
          {hints.slice(0, shown).map((hint) => (
            <li key={hint}>{hint}</li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
