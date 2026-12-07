import { changesBetween, setFile, treeOf } from "../gitFiles";
import type { ParsedCommand } from "../gitParser";
import type { GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import type { ExecutionResult } from "./types";

/**
 * Execute: git restore <path>...          (files back to the staged version)
 *          git restore --staged <path>... (unstage: index back to HEAD)
 */
export function executeRestore(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const index = state.index ?? {};
  const workdir = state.workdir ?? {};
  const source = command.staged ? treeOf(state, state.HEAD) : index;
  const target = command.staged ? index : workdir;
  const unmerged = state.merge?.conflicts ?? [];
  let next = target;
  const restored: string[] = [];

  for (const path of command.paths ?? []) {
    const everything = path === ".";
    // Untracked files have nothing to restore from, so "." leaves them alone
    const known = (file: string) =>
      Object.hasOwn(source, file) ||
      (Boolean(command.staged) && Object.hasOwn(index, file));

    if (!everything && !known(path) && !unmerged.includes(path)) {
      return {
        success: false,
        message: `error: pathspec '${path}' did not match any file known to git`,
      };
    }

    const files = everything
      ? changesBetween(source, target)
          .map((change) => change.path)
          .filter(known)
      : [path];

    for (const file of files) {
      if (unmerged.includes(file)) {
        return { success: false, message: `error: path '${file}' is unmerged` };
      }
      if (next[file] === source[file]) continue;
      next = setFile(next, file, source[file]);
      restored.push(file);
    }
  }

  const newState = deepCloneGitState(state);
  if (command.staged) newState.index = next;
  else newState.workdir = next;

  const done = command.staged ? "Unstaged" : "Restored";
  return {
    success: true,
    message: restored.length
      ? `${done}: ${restored.join(", ")}`
      : "Nothing to restore",
    newState,
  };
}
