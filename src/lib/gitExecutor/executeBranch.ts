import type { ParsedCommand } from "../gitParser";
import type { Branch, GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { resolveRef, restoreCommits } from "./refs";
import type { ExecutionResult } from "./types";

/**
 * Execute: git branch <name> [start]
 * Creates a new branch at the current commit, or at the given one
 */
export function executeBranch(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const branchName = command.branchName;

  if (!branchName) {
    return {
      success: false,
      message: "Branch name required",
    };
  }

  if (state.branches.has(branchName)) {
    return {
      success: false,
      message: `Branch '${branchName}' already exists`,
    };
  }

  const start = command.startPoint
    ? resolveRef(state, command.startPoint)
    : state.HEAD;
  if (start === null) {
    return {
      success: false,
      message: `fatal: not a valid commit: '${command.startPoint}'`,
    };
  }

  const newState = deepCloneGitState(state);
  restoreCommits(newState, start);
  const newBranch: Branch = {
    name: branchName,
    headCommitId: start,
    createdAt: Date.now(),
  };

  newState.branches.set(branchName, newBranch);

  return {
    success: true,
    message: `Created branch '${branchName}'`,
    newState,
  };
}
