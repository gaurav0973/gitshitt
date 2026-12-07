"use client";

import { useState } from "react";
import { SecondaryButton } from "@/components/playful/buttons";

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
    <div className="max-h-40 shrink-0 overflow-y-auto rounded-xl border-2 border-foreground bg-card px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm font-bold">
            {done ? "Solved" : label}: {title}
          </p>
          <p className="text-xs text-muted-foreground">{goal}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {!done && shown < hints.length ? (
            <SecondaryButton
              type="button"
              onClick={() => setShown(shown + 1)}
              className="px-3 py-1 text-xs"
            >
              {shown ? "Next hint" : "Show hint"}
            </SecondaryButton>
          ) : null}
          {onRestart ? (
            <SecondaryButton
              type="button"
              onClick={onRestart}
              className="px-3 py-1 text-xs"
            >
              Restart
            </SecondaryButton>
          ) : null}
          {onExit ? (
            <SecondaryButton
              type="button"
              onClick={onExit}
              className="px-3 py-1 text-xs"
            >
              Exit lesson
            </SecondaryButton>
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
