import { hasConflictMarkers } from "../gitConflicts";
import { changesBetween, type Files, setFile } from "../gitFiles";
import type { ParsedCommand } from "../gitParser";
import type { GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import type { ExecutionResult } from "./types";

/**
 * Execute: git add <path>... | git add . | git add -A
 */
export function executeAdd(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const workdir = state.workdir ?? {};
  let index: Files = state.index ?? {};
  const changed = changesBetween(index, workdir).map((change) => change.path);
  const staged = new Set<string>();
  const unresolved = new Set(state.merge?.conflicts);
  const resolved: string[] = [];

  for (const path of command.paths ?? []) {
    const everything = path === "." || path === "-A" || path === "--all";
    if (
      !everything &&
      !(path in workdir) &&
      !(path in index) &&
      !unresolved.has(path)
    ) {
      return {
        success: false,
        message: `fatal: pathspec '${path}' did not match any files`,
      };
    }
    // A conflict resolved back to our version changes nothing, but still counts
    for (const file of unresolved) {
      if (everything || file === path) {
        unresolved.delete(file);
        resolved.push(file);
      }
    }
    for (const file of everything ? changed : [path]) {
      if (index[file] === workdir[file]) continue;
      index = setFile(index, file, workdir[file]);
      staged.add(file);
    }
  }

  const newState = deepCloneGitState(state);
  newState.index = index;
  if (state.merge) {
    newState.merge = { ...state.merge, conflicts: [...unresolved] };
  }

  const marked = resolved.filter((file) =>
    hasConflictMarkers(workdir[file] ?? ""),
  );
  const names = Array.from(new Set([...staged, ...resolved]));
  // A stash conflict needs no commit: resolving every file finishes it
  const stashDone = state.merge?.kind === "stash" && unresolved.size === 0;
  if (stashDone) newState.merge = null;

  let message = names.length
    ? `Staged: ${names.join(", ")}`
    : "Nothing new to stage";
  if (marked.length) {
    message += `\nWarning: conflict markers are still in ${marked.join(", ")}`;
  }

  if (stashDone) {
    message +=
      "\nStash conflicts resolved. Remove the entry with git stash drop.";
  }

  return { success: true, message, newState };
}
