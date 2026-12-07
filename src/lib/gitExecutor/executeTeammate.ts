import { type Files, setFile } from "../gitFiles";
import { type Commit, type GitState, generateCommitId } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { reachableFrom } from "./reachableFrom";
import type { ExecutionResult } from "./types";

/**
 * Sandbox helper, not a git command: someone else pushes a commit to
 * origin/<current branch>, so that there is something to pull.
 */
export function executeTeammate(
  state: GitState,
  message: string,
  file?: { path: string; content: string },
): ExecutionResult {
  const branch = state.currentBranch;
  const remote = state.remote ?? { branches: {}, commits: {} };
  const parentId = remote.branches[branch] ?? state.HEAD;

  if (!parentId) {
    return { success: false, message: "Make a first commit before this." };
  }

  // origin keeps its own copy of the history behind the parent
  const commits: Record<string, Commit> = { ...remote.commits };
  for (const id of reachableFrom([parentId], state)) {
    const commit = state.commits.get(id);
    if (commit) commits[id] ??= commit;
  }

  const parentFiles: Files = commits[parentId]?.files ?? {};
  const id = generateCommitId();
  commits[id] = {
    id,
    message,
    parentId,
    author: "Teammate",
    timestamp: Date.now(),
    branch,
    files: file ? setFile(parentFiles, file.path, file.content) : parentFiles,
  };

  const newState = deepCloneGitState(state);
  newState.remote = {
    branches: { ...remote.branches, [branch]: id },
    commits,
  };

  return {
    success: true,
    message: `Teammate pushed '${message}' to origin/${branch}. Run git pull to get it.`,
    newState,
  };
}
