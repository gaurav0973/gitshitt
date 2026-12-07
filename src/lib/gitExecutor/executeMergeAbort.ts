import type { GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import type { ExecutionResult } from "./types";

/**
 * Execute: git merge --abort
 * Puts files back as they were before the merge. Files created since then
 * that git does not track are kept.
 */
export function executeMergeAbort(state: GitState): ExecutionResult {
  if (!state.merge) {
    return {
      success: false,
      message: "fatal: There is no merge to abort (MERGE_HEAD missing).",
    };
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

  return { success: true, message: "Merge aborted.", newState };
}
