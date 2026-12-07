import {
  changesBetween,
  type Files,
  moveFiles,
  setFile,
  treeOf,
} from "../gitFiles";
import type { GitState, PendingMerge } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import type { ExecutionResult } from "./types";

/** Write conflict markers into the files and wait for the user to resolve. */
export function startConflict(
  state: GitState,
  merged: { files: Files; conflicts: string[]; marked: Files },
  pending: Pick<
    PendingMerge,
    "kind" | "label" | "theirs" | "theirFiles" | "message"
  >,
  advice: string,
): ExecutionResult {
  const headFiles = treeOf(state, state.HEAD);
  const index = state.index ?? {};

  if (changesBetween(headFiles, index).length > 0) {
    return {
      success: false,
      message: "error: commit your staged changes first.",
    };
  }

  const moved = moveFiles(state, headFiles, {
    ...merged.files,
    ...merged.marked,
  });
  if ("error" in moved) {
    return { success: false, message: moved.error };
  }

  // Conflicted files stay unstaged until the user resolves them
  let stagedIndex = moved.index;
  for (const path of merged.conflicts) {
    stagedIndex = setFile(stagedIndex, path, headFiles[path]);
  }

  const newState = deepCloneGitState(state);
  newState.index = stagedIndex;
  newState.workdir = moved.workdir;
  newState.merge = {
    ...pending,
    conflicts: merged.conflicts,
    marked: merged.marked,
    before: { index, workdir: state.workdir ?? {} },
  };

  return {
    success: true,
    message: [
      ...merged.conflicts.map(
        (path) => `CONFLICT (content): Merge conflict in ${path}`,
      ),
      advice,
    ].join("\n"),
    newState,
  };
}
