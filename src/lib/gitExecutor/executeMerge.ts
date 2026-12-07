import { withConflictMarkers } from "../gitConflicts";
import {
  changesBetween,
  conflictMessage,
  type Files,
  mergeTrees,
  moveFiles,
  setFile,
  treeOf,
} from "../gitFiles";
import type { ParsedCommand } from "../gitParser";
import { gitConfig } from "../gitGraphConfig";
import { generateCommitId, type Commit, type GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { executeSquashMerge } from "./executeSquashMerge";
import { findMergeBase } from "./findMergeBase";
import { isAncestor } from "./isAncestor";
import type { ExecutionResult } from "./types";

/**
 * Execute: git merge <branch> | git merge --squash <branch>
 * Merges another branch into the current branch
 */
export function executeMerge(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const sourceBranchName = command.targetBranch;

  if (!sourceBranchName) {
    return {
      success: false,
      message: "Branch name required for merge",
    };
  }

  if (sourceBranchName === state.currentBranch) {
    return {
      success: false,
      message: "Cannot merge a branch into itself",
    };
  }

  const sourceBranch = state.branches.get(sourceBranchName);
  if (!sourceBranch) {
    return {
      success: false,
      message: `Branch '${sourceBranchName}' does not exist`,
    };
  }

  if (
    !sourceBranch.headCommitId ||
    isAncestor(sourceBranch.headCommitId, state.HEAD, state)
  ) {
    return {
      success: true,
      message: "Already up to date.",
    };
  }

  const newState = deepCloneGitState(state);

  // Check if this can be a fast-forward merge
  // Fast-forward: current branch is an ancestor of source branch
  const canFastForward =
    !state.HEAD || isAncestor(state.HEAD, sourceBranch.headCommitId, state);

  const headFiles = treeOf(state, state.HEAD);
  const sourceFiles = treeOf(state, sourceBranch.headCommitId);
  const base = findMergeBase(state.HEAD, sourceBranch.headCommitId, state);
  const merged = canFastForward
    ? { files: sourceFiles, conflicts: [] }
    : mergeTrees(treeOf(state, base ?? ""), headFiles, sourceFiles);

  if (merged.conflicts.length > 0) {
    if (command.squash) {
      return {
        success: false,
        message: conflictMessage(merged.conflicts, "squash merge"),
      };
    }
    return startConflictedMerge(state, sourceBranchName, merged);
  }

  const moved = moveFiles(state, headFiles, merged.files);
  if ("error" in moved) {
    return { success: false, message: moved.error };
  }
  Object.assign(newState, moved);

  // Handle squash merge: the result stays staged until the next commit
  if (command.squash) {
    return executeSquashMerge(sourceBranchName, sourceBranch, state, newState);
  }

  // Handle fast-forward merge
  if (canFastForward) {
    const currentBranch = newState.branches.get(state.currentBranch);
    if (currentBranch) {
      currentBranch.headCommitId = sourceBranch.headCommitId;
    }
    newState.HEAD = sourceBranch.headCommitId;

    return {
      success: true,
      message: `Fast-forward merged '${sourceBranchName}' into '${state.currentBranch}'`,
      newState,
    };
  }

  // Create a regular merge commit
  const mergeCommitId = generateCommitId();
  const mergeCommit: Commit = {
    id: mergeCommitId,
    message: `Merge branch '${sourceBranchName}' into '${state.currentBranch}'`,
    parentId: state.HEAD, // Keep for backwards compatibility
    parentIds: [state.HEAD, sourceBranch.headCommitId], // Store both parents for merge visualization
    author: "You",
    timestamp: Date.now(),
    branch: state.currentBranch,
    mergeType: gitConfig.MERGE_TYPE,
    files: merged.files,
  };

  newState.commits.set(mergeCommitId, mergeCommit);

  // Update current branch to point to merge commit
  const currentBranch = newState.branches.get(state.currentBranch);
  if (currentBranch) {
    currentBranch.headCommitId = mergeCommitId;
  }

  newState.HEAD = mergeCommitId;

  return {
    success: true,
    message: `Merged '${sourceBranchName}' into '${state.currentBranch}'`,
    newState,
  };
}

function startConflictedMerge(
  state: GitState,
  label: string,
  merged: { files: Files; conflicts: string[] },
): ExecutionResult {
  const headFiles = treeOf(state, state.HEAD);
  const index = state.index ?? {};

  if (changesBetween(headFiles, index).length > 0) {
    return {
      success: false,
      message: "error: commit your staged changes before merging.",
    };
  }

  const theirs = state.branches.get(label)?.headCommitId ?? "";
  const theirFiles = treeOf(state, theirs);
  let target = merged.files;
  for (const path of merged.conflicts) {
    target = setFile(
      target,
      path,
      withConflictMarkers(headFiles[path], theirFiles[path], label),
    );
  }

  const moved = moveFiles(state, headFiles, target);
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
    theirs,
    label,
    conflicts: merged.conflicts,
    before: { index, workdir: state.workdir ?? {} },
  };

  return {
    success: true,
    message: [
      ...merged.conflicts.map(
        (path) => `CONFLICT (content): Merge conflict in ${path}`,
      ),
      "Automatic merge failed; fix conflicts and then commit the result.",
    ].join("\n"),
    newState,
  };
}
