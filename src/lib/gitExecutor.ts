/**
 * Git Command Executor
 * Executes parsed git commands and updates the git state
 */

import { type ParsedCommand, validateCommand } from "./gitParser";
import { type GitState, getBranchNames } from "./gitState";
import { executeAdd } from "./gitExecutor/executeAdd";
import { executeBranch } from "./gitExecutor/executeBranch";
import { executeBranchDelete } from "./gitExecutor/executeBranchDelete";
import { executeBranchList } from "./gitExecutor/executeBranchList";
import { executeBranchRename } from "./gitExecutor/executeBranchRename";
import { executeCheckout } from "./gitExecutor/executeCheckout";
import { executeCommit } from "./gitExecutor/executeCommit";
import { executeLog } from "./gitExecutor/executeLog";
import { executeMerge } from "./gitExecutor/executeMerge";
import { executeMergeAbort } from "./gitExecutor/executeMergeAbort";
import { executePick } from "./gitExecutor/executePick";
import { executePull } from "./gitExecutor/executePull";
import { executeRebase } from "./gitExecutor/executeRebase";
import { executeReset } from "./gitExecutor/executeReset";
import { executeRestore } from "./gitExecutor/executeRestore";
import { executeStash } from "./gitExecutor/executeStash";
import { executeSquash } from "./gitExecutor/executeSquash";
import { executeStatus } from "./gitExecutor/executeStatus";
import { executeTag } from "./gitExecutor/executeTag";
import { resolveRef } from "./gitExecutor/refs";
import type { ExecutionResult } from "./gitExecutor/types";

export type { ExecutionResult } from "./gitExecutor/types";

/**
 * Execute a parsed git command and return the updated state
 */
export function executeCommand(
  command: ParsedCommand,
  currentState: GitState,
  p0: { allowFastForwardMerges: boolean },
): ExecutionResult {
  // Preserve signature for existing call sites
  void p0;

  const detached = detachedCheckoutHint(command, currentState);
  if (detached) {
    return { success: false, message: detached };
  }

  // Validate command first
  const validation = validateCommand(
    command,
    currentState.currentBranch,
    getBranchNames(currentState),
  );

  if (!validation.valid) {
    return {
      success: false,
      message: validation.reason,
    };
  }

  if (currentState.merge && blockedWhileMerging(command)) {
    const kind = currentState.merge.kind ?? "merge";
    return {
      success: false,
      message:
        kind === "stash"
          ? "error: you have stash conflicts. Fix the files and run git add."
          : `error: you have a ${kind} in progress. Finish it with git commit, or run git ${kind} --abort.`,
    };
  }

  try {
    const result = dispatch(command, currentState);
    return recordReflog(command, currentState, result);
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Execution error",
    };
  }
}

/** git checkout <commit> would detach HEAD, which the sandbox cannot show. */
function detachedCheckoutHint(
  command: ParsedCommand,
  state: GitState,
): string | null {
  const name = command.branchName;
  if (
    (command.type !== "checkout" && command.type !== "switch") ||
    command.createBranch ||
    !name ||
    state.branches.has(name) ||
    !resolveRef(state, name)
  ) {
    return null;
  }
  return `This sandbox can't check out a commit directly (detached HEAD).
Make a branch there instead: git checkout -b <name> ${name}`;
}

/** Note every move of HEAD, so that git reflog can find old commits. */
function recordReflog(
  command: ParsedCommand,
  before: GitState,
  result: ExecutionResult,
): ExecutionResult {
  const after = result.newState;
  // A rename changes the branch name but does not move HEAD
  if (
    command.type === "branch-rename" ||
    !after?.HEAD ||
    (after.HEAD === before.HEAD && after.currentBranch === before.currentBranch)
  ) {
    return result;
  }

  let action = command.rawInput.trim().replace(/^git\s+/i, "");
  if (command.type === "commit") {
    const kind = command.amend ? "commit (amend)" : "commit";
    action = `${kind}: ${after.commits.get(after.HEAD)?.message ?? ""}`;
  } else if (after.currentBranch !== before.currentBranch) {
    action = `checkout: moving from ${before.currentBranch} to ${after.currentBranch}`;
  }

  after.reflog = [{ id: after.HEAD, action }, ...(after.reflog ?? [])].slice(
    0,
    100,
  );
  return result;
}

function dispatch(
  command: ParsedCommand,
  currentState: GitState,
): ExecutionResult {
  switch (command.type) {
    case "commit":
      return executeCommit(command, currentState);
    case "add":
      return executeAdd(command, currentState);
    case "branch":
      return executeBranch(command, currentState);
    case "branch-delete":
      return executeBranchDelete(command, currentState);
    case "branch-rename":
      return executeBranchRename(command, currentState);
    case "restore":
      return executeRestore(command, currentState);
    case "checkout":
      return executeCheckout(command, currentState);
    case "switch":
      return executeCheckout(command, currentState);
    case "merge":
      return executeMerge(command, currentState);
    case "merge-abort":
      return executeMergeAbort(currentState);
    case "pull":
      return executePull(command, currentState);
    case "rebase":
      return executeRebase(command, currentState);
    case "squash":
      return executeSquash(command, currentState);
    case "tag":
      return executeTag(command, currentState);
    case "branch-list":
      return executeBranchList(currentState);
    case "log":
      return executeLog(command, currentState);
    case "status":
      return executeStatus(currentState);
    case "reset":
      return executeReset(command, currentState);
    case "cherry-pick":
    case "revert":
      return executePick(command, currentState);
    case "continue":
      if (
        !currentState.merge ||
        (currentState.merge.kind ?? "merge") !== command.operation
      ) {
        return {
          success: false,
          message: `fatal: There is no ${command.operation} in progress.`,
        };
      }
      return executeCommit(
        { type: "commit", rawInput: command.rawInput },
        currentState,
      );
    case "abort":
      return executeMergeAbort(currentState, command.operation);
    case "stash":
      return executeStash(command, currentState);
    case "reflog":
      return {
        success: true,
        message:
          currentState.reflog
            ?.map((entry, i) => `${entry.id} HEAD@{${i}}: ${entry.action}`)
            .join("\n") || "(reflog is empty)",
      };
    default:
      return {
        success: false,
        message: "Unknown command",
      };
  }
}

function blockedWhileMerging(command: ParsedCommand): boolean {
  if (command.type === "reset") return command.resetMode !== "--hard";
  if (command.type === "stash") {
    return command.stashAction !== "list" && command.stashAction !== "drop";
  }
  return [
    "checkout",
    "switch",
    "merge",
    "pull",
    "rebase",
    "squash",
    "cherry-pick",
    "revert",
  ].includes(command.type);
}
