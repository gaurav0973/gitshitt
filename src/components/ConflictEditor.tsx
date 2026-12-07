"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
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
      <Button
        variant="outline"
        size="sm"
        type="button"
        onClick={() => onRun(`git ${kind} --abort`)}
      >
        Abort {kind}
      </Button>
    );

  if (!path) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
        <p className="text-lg font-medium">All conflicts resolved</p>
        <p className="text-sm text-muted-foreground">
          One step left: run {finish} to finish.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => onRun(finish ?? "git commit")}
          >
            Complete {kind}
          </Button>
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
      <Segmented
        label="Conflicted file"
        value={path}
        onChange={setSelected}
        options={merge.conflicts.map((file) => ({ value: file, label: file }))}
        className="w-fit shrink-0"
      />

      <div className="grid gap-2 sm:grid-cols-2">
        <Side title={`Yours (${state.currentBranch})`} content={ours} />
        <Side title={`Theirs (${merge.label})`} content={theirs} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => onEdit(path, keep("ours"))}
        >
          Keep yours
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => onEdit(path, keep("theirs"))}
        >
          Keep theirs
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => onEdit(path, keep("both"))}
        >
          Keep both
        </Button>
      </div>

      <label className="flex min-h-32 flex-1 flex-col gap-1 text-xs font-medium">
        Result {content === undefined ? "(file will be deleted)" : ""}
        <textarea
          value={content ?? ""}
          onChange={(event) => onEdit(path, event.target.value)}
          spellCheck={false}
          className="min-h-0 flex-1 resize-none rounded-md border border-card-edge bg-background/60 p-2 font-mono text-sm font-normal outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={unfinished}
          onClick={() => onRun(`git add ${quote(path)}`)}
        >
          Mark resolved
        </Button>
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
    <div className="min-w-0 rounded-md border border-card-edge p-2">
      <p className="mb-1 text-xs font-medium">{title}</p>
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
      <p className="text-lg font-medium">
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
      <Button asChild size="sm">
        <Link href="/payment">Get Pro, ₹149</Link>
      </Button>
    </div>
  );
}
