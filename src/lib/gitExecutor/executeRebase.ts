import {
  changesBetween,
  conflictMessage,
  mergeTrees,
  moveFiles,
  treeOf,
} from "../gitFiles";
import type { ParsedCommand } from "../gitParser";
import { type Commit, type GitState, generateCommitId } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { isAncestor } from "./isAncestor";
import { pruneUnreachable } from "./pruneUnreachable";
import { reachableFrom } from "./reachableFrom";
import type { ExecutionResult } from "./types";

/**
 * Execute: git rebase <branch>
 * Rebases the current branch onto another branch
 * This moves all commits from the current branch on top of the target branch
 */
export function executeRebase(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const targetBranchName = command.targetBranch;

  if (!targetBranchName) {
    return {
      success: false,
      message: "Branch name required for rebase",
    };
  }

  if (targetBranchName === state.currentBranch) {
    return {
      success: false,
      message: "Cannot rebase a branch onto itself",
    };
  }

  const targetBranch = state.branches.get(targetBranchName);
  if (!targetBranch) {
    return {
      success: false,
      message: `Branch '${targetBranchName}' does not exist`,
    };
  }

  const newState = deepCloneGitState(state);
  const currentBranch = newState.branches.get(state.currentBranch);
  if (!currentBranch) {
    return {
      success: false,
      message: `Current branch not found`,
    };
  }

  const headId = currentBranch.headCommitId;
  const ontoId = targetBranch.headCommitId;

  const index = state.index ?? {};
  const headFiles = treeOf(state, headId);
  const dirty =
    changesBetween(headFiles, index).length > 0 ||
    changesBetween(index, state.workdir ?? {}).some(
      (change) => change.kind !== "new file",
    );
  if (dirty) {
    return {
      success: false,
      message: "error: cannot rebase: you have uncommitted changes.",
    };
  }

  if (!ontoId || (headId && isAncestor(ontoId, headId, state))) {
    return {
      success: true,
      message: `'${state.currentBranch}' is already up to date with '${targetBranchName}'`,
      newState,
    };
  }

  if (!headId || isAncestor(headId, ontoId, state)) {
    const moved = moveFiles(state, headFiles, treeOf(state, ontoId));
    if ("error" in moved) {
      return { success: false, message: moved.error };
    }
    Object.assign(newState, moved);
    currentBranch.headCommitId = ontoId;
    newState.HEAD = ontoId;
    return {
      success: true,
      message: `Fast-forwarded '${state.currentBranch}' to '${targetBranchName}'`,
      newState,
    };
  }

  // Replay our own commits on top of the target. Like real git, each one
  // becomes a new commit and merge commits are left out.
  const upstream = reachableFrom([ontoId], state);
  const toReplay = Array.from(reachableFrom([headId], state))
    .filter((id) => !upstream.has(id))
    .map((id) => state.commits.get(id))
    .filter((commit): commit is Commit => !!commit && !commit.parentIds);

  let newParentId = ontoId;
  const now = Date.now();
  let files = treeOf(state, ontoId);

  for (const [position, commit] of toReplay.entries()) {
    const replayed = mergeTrees(
      treeOf(state, commit.parentId ?? ""),
      files,
      commit.files ?? {},
    );
    if (replayed.conflicts.length > 0) {
      return {
        success: false,
        message: conflictMessage(replayed.conflicts, "rebase"),
      };
    }
    files = replayed.files;

    const id = generateCommitId();
    newState.commits.set(id, {
      ...commit,
      id,
      parentId: newParentId,
      branch: state.currentBranch,
      timestamp: now + position,
      files,
      mergeType: "rebase",
    });
    newParentId = id;
  }

  const moved = moveFiles(state, headFiles, files);
  if ("error" in moved) {
    return { success: false, message: moved.error };
  }
  Object.assign(newState, moved);

  currentBranch.headCommitId = newParentId;
  newState.HEAD = newParentId;
  pruneUnreachable(newState);

  return {
    success: true,
    message: `Rebased '${state.currentBranch}' onto '${targetBranchName}'`,
    newState,
  };
}
