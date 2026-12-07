import type { GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import type { ExecutionResult } from "./types";

/**
 * Execute: git merge|cherry-pick|revert --abort
 * Puts files back as they were before the merge. Files created since then
 * that git does not track are kept.
 */
export function executeMergeAbort(
  state: GitState,
  kind: "merge" | "cherry-pick" | "revert" = "merge",
): ExecutionResult {
  if (!state.merge || (state.merge.kind ?? "merge") !== kind) {
    return { success: false, message: `fatal: There is no ${kind} to abort.` };
  }

  const { before } = state.merge;
  const created = Object.entries(state.workdir ?? {}).filter(
    ([path]) =>
      !Object.hasOwn(state.index ?? {}, path) &&
      !Object.hasOwn(before.workdir, path),
  );

  const newState = deepCloneGitState(state);
  newState.index = before.index;
  newState.workdir = { ...before.workdir, ...Object.fromEntries(created) };
  newState.merge = null;

  return {
    success: true,
    message: `${kind[0].toUpperCase()}${kind.slice(1)} aborted.`,
    newState,
  };
}
