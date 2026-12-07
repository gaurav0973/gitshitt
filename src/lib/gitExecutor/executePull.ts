import type { ParsedCommand } from "../gitParser";
import type { GitState } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { executeMerge } from "./executeMerge";
import { reachableFrom } from "./reachableFrom";
import type { ExecutionResult } from "./types";

/**
 * Execute: git pull [origin [branch]]
 * Fetches the branch from the simulated origin, then merges it.
 */
export function executePull(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const remoteName = command.remoteName ?? "origin";
  const branch = command.remoteBranch ?? state.currentBranch;

  if (remoteName !== "origin") {
    return {
      success: false,
      message: `fatal: '${remoteName}' does not appear to be a git repository`,
    };
  }

  const remoteHead = state.remote?.branches[branch];
  if (!state.remote || !remoteHead) {
    return {
      success: true,
      message: `Already up to date.\nTip: run teammate "message" to add a commit on origin, then pull.`,
    };
  }

  // Fetch: copy over the commits we do not have yet
  const fetched = deepCloneGitState(state);
  const remoteView = {
    ...state,
    commits: new Map(Object.entries(state.remote.commits)),
  };
  for (const id of reachableFrom([remoteHead], remoteView)) {
    const commit = state.remote.commits[id];
    if (!fetched.commits.has(id)) fetched.commits.set(id, commit);
  }
  fetched.tracking = { ...state.tracking, [branch]: remoteHead };

  // Merge: borrow a temporary branch name for origin/<branch>
  const upstream = `origin/${branch}`;
  fetched.branches.set(upstream, {
    name: upstream,
    headCommitId: remoteHead,
    createdAt: Date.now(),
  });
  const result = executeMerge(
    { type: "merge", targetBranch: upstream, rawInput: command.rawInput },
    fetched,
  );
  if (!result.success) return result;

  const newState = result.newState ?? fetched;
  newState.branches.delete(upstream);

  return { ...result, newState };
}
