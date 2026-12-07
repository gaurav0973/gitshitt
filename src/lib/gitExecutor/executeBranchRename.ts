import type { ParsedCommand } from "../gitParser";
import type { Commit, GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import type { ExecutionResult } from "./types";

const fail = (message: string): ExecutionResult => ({
  success: false,
  message,
});

/**
 * Execute: git branch -m [old] <new>   (-M also replaces an existing branch)
 */
export function executeBranchRename(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const from = command.branchName ?? state.currentBranch;
  const to = command.newName ?? "";

  if (!state.branches.has(from)) return fail(`Branch '${from}' does not exist`);
  if (from === to) {
    return { success: true, message: `Branch is already named '${to}'` };
  }
  // The graph, lessons and goals all expect a branch called main
  if (from === "main" || to === "main") {
    return fail(
      "This sandbox always keeps a branch named main. Rename another branch.",
    );
  }
  if (state.branches.has(to) && !command.force) {
    return fail(`fatal: a branch named '${to}' already exists`);
  }
  if (to === state.currentBranch) {
    return fail(`Cannot replace '${to}': it is checked out`);
  }

  const newState = deepCloneGitState(state);
  newState.branches.delete(to);
  // Rebuilt so the branch keeps its place in the list
  newState.branches = new Map(
    Array.from(newState.branches, ([name, branch]) =>
      name === from ? [to, { ...branch, name: to }] : [name, branch],
    ),
  );

  // Commits remember their branch, which decides their lane in the graph
  const relabel = (commit: Commit): Commit =>
    commit.branch === from ? { ...commit, branch: to } : commit;
  newState.commits = new Map(
    Array.from(newState.commits, ([id, commit]) => [id, relabel(commit)]),
  );
  newState.lost = Object.fromEntries(
    Object.entries(newState.lost ?? {}).map(([id, c]) => [id, relabel(c)]),
  );

  if (newState.currentBranch === from) newState.currentBranch = to;

  return {
    success: true,
    message: `Renamed branch '${from}' to '${to}'`,
    newState,
  };
}
