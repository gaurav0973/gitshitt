import { changesBetween, setFile, treeOf } from "../gitFiles";
import type { ParsedCommand } from "../gitParser";
import { generateCommitId, type Commit, type GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { pruneUnreachable } from "./pruneUnreachable";
import type { ExecutionResult } from "./types";

/**
 * Execute: git commit --amend [-m "message"]
 * Replaces the last commit. The old one stays reachable through the reflog.
 */
function amendCommit(command: ParsedCommand, state: GitState): ExecutionResult {
  const branch = state.branches.get(state.currentBranch);
  const old = state.commits.get(branch?.headCommitId ?? "");

  if (state.merge) {
    return {
      success: false,
      message: `fatal: cannot amend while a ${state.merge.kind ?? "merge"} is in progress.`,
    };
  }
  if (command.branchName) {
    return { success: false, message: "--amend works on the current branch." };
  }
  if (!old) {
    return { success: false, message: "fatal: You have nothing to amend." };
  }

  let index = state.index ?? {};
  if (command.all) {
    for (const path of Object.keys(index)) {
      index = setFile(index, path, state.workdir?.[path]);
    }
  }

  const id = generateCommitId();
  const message = command.message || old.message;
  const newState = deepCloneGitState(state);
  newState.commits.set(id, {
    ...old,
    id,
    message,
    timestamp: Date.now(),
    branch: state.currentBranch,
    files: index,
  });
  newState.index = index;
  newState.pendingSquash = null;
  const moved = newState.branches.get(state.currentBranch);
  if (moved) moved.headCommitId = id;
  newState.HEAD = id;
  pruneUnreachable(newState);

  return {
    success: true,
    message: `[${state.currentBranch} ${id}] ${message}`,
    newState,
  };
}

/**
 * Execute: git commit -m "message" [-b branch]
 * Creates a new commit on the current branch or specified branch
 *
 * If there is a pending squash merge, this commit will consume it and become
 * a linear commit (not a merge commit) with a single parent.
 */
export function executeCommit(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  if (command.amend) return amendCommit(command, state);

  const merging = state.merge;
  if (merging && merging.conflicts.length > 0) {
    return {
      success: false,
      message: `error: Committing is not possible because you have unmerged files:\n  ${merging.conflicts.join("\n  ")}\nFix them, then run git add.`,
    };
  }
  if (merging && command.branchName) {
    return { success: false, message: "Finish the merge first." };
  }
  // Only a real merge gets two parents; cherry-pick and revert get one
  const isMerge = merging && (merging.kind ?? "merge") === "merge";

  const message =
    command.message ||
    merging?.message ||
    (isMerge
      ? `Merge branch '${merging.label}' into '${state.currentBranch}'`
      : "");
  if (!message) {
    return {
      success: false,
      message: 'Commit requires a message: git commit -m "your message"',
    };
  }
  const targetBranchName = command.branchName || state.currentBranch;

  // If a specific branch is targeted, validate it exists
  if (command.branchName && !state.branches.has(command.branchName)) {
    return {
      success: false,
      message: `Branch '${command.branchName}' does not exist`,
    };
  }

  const targetBranch = state.branches.get(targetBranchName);
  if (!targetBranch) {
    return {
      success: false,
      message: `Branch '${targetBranchName}' not found`,
    };
  }

  // Allow initial commit even if there's no current commit
  const isInitialCommit = targetBranch.headCommitId === "";
  const parentCommitId = isInitialCommit ? null : targetBranch.headCommitId;

  const onCurrent = targetBranchName === state.currentBranch;
  const workdir = state.workdir ?? {};
  let index = state.index ?? {};
  let files = treeOf(state, targetBranch.headCommitId);

  if (onCurrent) {
    // -a stages changes to tracked files, never untracked ones
    if (command.all) {
      for (const path of Object.keys(index)) {
        index = setFile(index, path, workdir[path]);
      }
    }

    // With no files at all, empty commits are allowed to practice the graph
    const hasFiles = Object.keys({ ...files, ...index, ...workdir }).length > 0;
    if (
      hasFiles &&
      !state.pendingSquash &&
      !merging &&
      changesBetween(files, index).length === 0
    ) {
      return {
        success: false,
        message: changesBetween(index, workdir).length
          ? 'no changes added to commit (use "git add")'
          : "nothing to commit, working tree clean",
      };
    }
    files = index;
  }

  // Create new commit
  const newCommitId = generateCommitId();
  const newCommit: Commit = {
    id: newCommitId,
    message,
    parentId: parentCommitId,
    author: "You",
    timestamp: Date.now(),
    branch: targetBranchName,
    files,
    ...(isMerge && {
      parentIds: [targetBranch.headCommitId, merging.theirs],
      mergeType: "merge" as const,
    }),
  };

  // Update state
  const newState = deepCloneGitState(state);
  newState.commits.set(newCommitId, newCommit);
  newState.index = index;
  newState.merge = null;

  // If there was a pending squash merge on the current branch and we're committing to the current branch
  // consume it (clear the pending squash but don't treat this commit as a merge commit)
  if (
    state.pendingSquash &&
    targetBranchName === state.currentBranch &&
    newState.pendingSquash
  ) {
    newState.pendingSquash = null;
  }

  // Update target branch to point to new commit
  const newTargetBranch = newState.branches.get(targetBranchName);
  if (newTargetBranch) {
    newTargetBranch.headCommitId = newCommitId;
  }

  // Only update HEAD if committing to current branch
  if (targetBranchName === state.currentBranch) {
    newState.HEAD = newCommitId;
  }

  return {
    success: true,
    message: `[${targetBranchName} ${newCommitId}] ${message}`,
    newState,
  };
}
