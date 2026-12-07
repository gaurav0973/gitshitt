import { treeOf } from "../gitFiles";
import type { ParsedCommand } from "../gitParser";
import type { GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { pruneUnreachable } from "./pruneUnreachable";
import type { ExecutionResult } from "./types";

/**
 * Execute: git reset --hard|--soft HEAD~N
 */
export function executeReset(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const mode = command.resetMode;
  const target = command.resetTarget;

  if (!mode || !target) {
    return {
      success: false,
      message: "Reset requires mode and target (e.g. git reset --hard HEAD~1)",
    };
  }

  const currentBranch = state.branches.get(state.currentBranch);
  if (!currentBranch || !currentBranch.headCommitId) {
    return {
      success: false,
      message: "Cannot reset: current branch has no commits",
    };
  }

  const match = /^HEAD(?:~(\d+))?$/.exec(target);
  if (!match) {
    return {
      success: false,
      message: "Only HEAD or HEAD~<n> targets are supported",
    };
  }

  const steps = match[1] ? Number.parseInt(match[1], 10) : 0;
  let nextHeadId: string | null = currentBranch.headCommitId;

  for (let i = 0; i < steps; i += 1) {
    // @ts-expect-error
    const commit = nextHeadId ? state.commits.get(nextHeadId) : undefined;
    if (!commit) {
      nextHeadId = null;
      break;
    }
    nextHeadId = commit.parentId ?? commit.parentIds?.[0] ?? null;
  }

  if (!nextHeadId) {
    return {
      success: false,
      message: `Cannot reset ${target}: target commit does not exist`,
    };
  }

  const newState = deepCloneGitState(state);
  const branchToMove = newState.branches.get(newState.currentBranch);

  if (!branchToMove) {
    return {
      success: false,
      message: "Current branch not found",
    };
  }

  branchToMove.headCommitId = nextHeadId;
  newState.HEAD = nextHeadId;

  if (mode === "--hard") {
    newState.pendingSquash = null;
    newState.merge = null;

    // Tracked files match the target; untracked files are left alone
    const tracked = state.index ?? {};
    const targetFiles = treeOf(state, nextHeadId);
    const untracked = Object.entries(state.workdir ?? {}).filter(
      ([path]) => !Object.hasOwn(tracked, path),
    );
    newState.index = targetFiles;
    newState.workdir = { ...Object.fromEntries(untracked), ...targetFiles };
    pruneUnreachable(newState);
  }

  return {
    success: true,
    message: `Reset current branch to ${target} (${mode})`,
    newState,
  };
}
