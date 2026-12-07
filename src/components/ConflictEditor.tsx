"use client";

import { useState } from "react";
import {
  PillTab,
  PrimaryLink,
  SecondaryButton,
} from "@/components/playful/buttons";
import {
  conflictSides,
  hasConflictMarkers,
  resolveMarkers,
} from "@/lib/gitConflicts";
import type { GitState } from "@/lib/gitState";

interface ConflictEditorProps {
  state: GitState;
  isPro: boolean;
  /** Change a file's content; undefined deletes it. */
  onEdit: (path: string, content: string | undefined) => void;
  /** Run a git command as if it were typed in the terminal. */
  onRun: (command: string) => void;
}

const quote = (path: string) => (path.includes(" ") ? `"${path}"` : path);

export function ConflictEditor({
  state,
  isPro,
  onEdit,
  onRun,
}: ConflictEditorProps) {
  const [selected, setSelected] = useState("");
  const merge = state.merge;
  if (!merge) return null;

  const kind = merge.kind ?? "merge";
  // A stash conflict is finished by git add, so there is no commit step
  const finish =
    kind === "merge"
      ? "git commit"
      : kind === "stash"
        ? null
        : `git ${kind} --continue`;

  if (!isPro) {
    return <LockedEditor files={merge.conflicts} finish={finish} />;
  }

  const path = merge.conflicts.includes(selected)
    ? selected
    : merge.conflicts[0];
  const abort =
    kind === "stash" ? null : (
      <SecondaryButton
        type="button"
        onClick={() => onRun(`git ${kind} --abort`)}
        className="px-3 py-1.5 text-xs"
      >
        Abort {kind}
      </SecondaryButton>
    );

  if (!path) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
        <p className="font-heading text-lg font-extrabold">
          All conflicts resolved
        </p>
        <p className="text-sm text-muted-foreground">
          One step left: run {finish} to finish.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <SecondaryButton
            type="button"
            onClick={() => onRun(finish ?? "git commit")}
            className="px-3 py-1.5 text-xs"
          >
            Complete {kind}
          </SecondaryButton>
          {abort}
        </div>
      </div>
    );
  }

  const { ours, theirs } = conflictSides(state, path);
  const content = state.workdir?.[path];
  // Resolve only the conflicting lines, keeping both sides' other changes.
  // If one side deleted the file, keeping a side means keeping the whole file.
  const marked = merge.marked?.[path] ?? content ?? "";
  const keep = (side: "ours" | "theirs" | "both") => {
    if (ours !== undefined && theirs !== undefined) {
      return resolveMarkers(marked, side);
    }
    return side === "ours"
      ? ours
      : side === "theirs"
        ? theirs
        : (ours ?? theirs);
  };
  const unfinished = content !== undefined && hasConflictMarkers(content);

  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto p-3">
      <div className="flex flex-wrap items-center gap-1">
        {merge.conflicts.map((file) => (
          <PillTab
            key={file}
            type="button"
            active={file === path}
            onClick={() => setSelected(file)}
            className="px-3 py-1"
          >
            {file}
          </PillTab>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Side title={`Yours (${state.currentBranch})`} content={ours} />
        <Side title={`Theirs (${merge.label})`} content={theirs} />
      </div>

      <div className="flex flex-wrap gap-2">
        <SecondaryButton
          type="button"
          onClick={() => onEdit(path, keep("ours"))}
          className="px-3 py-1.5 text-xs"
        >
          Keep yours
        </SecondaryButton>
        <SecondaryButton
          type="button"
          onClick={() => onEdit(path, keep("theirs"))}
          className="px-3 py-1.5 text-xs"
        >
          Keep theirs
        </SecondaryButton>
        <SecondaryButton
          type="button"
          onClick={() => onEdit(path, keep("both"))}
          className="px-3 py-1.5 text-xs"
        >
          Keep both
        </SecondaryButton>
      </div>

      <label className="flex min-h-32 flex-1 flex-col gap-1 text-xs font-bold">
        Result {content === undefined ? "(file will be deleted)" : ""}
        <textarea
          value={content ?? ""}
          onChange={(event) => onEdit(path, event.target.value)}
          spellCheck={false}
          className="min-h-0 flex-1 resize-none rounded-xl border-2 border-foreground bg-card p-2 font-mono text-sm font-normal"
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <SecondaryButton
          type="button"
          disabled={unfinished}
          onClick={() => onRun(`git add ${quote(path)}`)}
          className="px-3 py-1.5 text-xs disabled:opacity-40"
        >
          Mark resolved
        </SecondaryButton>
        {abort}
        {unfinished ? (
          <span className="text-xs text-muted-foreground">
            Remove the &lt;&lt;&lt;&lt;&lt;&lt;&lt;, ======= and
            &gt;&gt;&gt;&gt;&gt;&gt;&gt; lines first.
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Side({ title, content }: { title: string; content?: string }) {
  return (
    <div className="min-w-0 rounded-xl border-2 border-border bg-muted p-2">
      <p className="mb-1 text-xs font-bold">{title}</p>
      <pre className="max-h-28 overflow-auto font-mono text-xs">
        {content ?? "(deleted)"}
      </pre>
    </div>
  );
}

function LockedEditor({
  files,
  finish,
}: {
  files: string[];
  finish: string | null;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 overflow-y-auto p-4 text-center">
      <p className="font-heading text-lg font-extrabold">
        {files.length ? "Conflict!" : "Conflicts resolved"}
      </p>
      {files.length ? (
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Fix it in the terminal for free:</p>
          <p className="font-mono text-xs">cat {files[0]}</p>
          <p className="font-mono text-xs">
            echo "your answer" &gt; {files[0]}
          </p>
          <p className="font-mono text-xs">git add {files[0]}</p>
          {finish ? <p className="font-mono text-xs">{finish}</p> : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Run {finish} in the terminal to finish.
        </p>
      )}
      <p className="text-sm">
        Pro adds a visual editor: compare both sides and resolve in one click.
      </p>
      <PrimaryLink href="/payment" className="px-4 py-2 text-sm">
        Get Pro — ₹149
      </PrimaryLink>
    </div>
  );
}
