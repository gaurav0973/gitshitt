import { changesBetween, mergeTrees, moveFiles, treeOf } from "../gitFiles";
import type { ParsedCommand } from "../gitParser";
import { type GitState, generateCommitId } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { allCommits, resolveRef } from "./refs";
import { startConflict } from "./startConflict";
import type { ExecutionResult } from "./types";

const fail = (message: string): ExecutionResult => ({
  success: false,
  message,
});

/**
 * Execute: git cherry-pick <commit> | git revert <commit>
 * Both apply one commit's change on top of HEAD; revert applies it backwards.
 */
export function executePick(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const kind = command.type === "revert" ? "revert" : "cherry-pick";
  const ref = command.ref ?? "";
  const commits = allCommits(state);
  const id = resolveRef(state, ref);
  const commit = id ? commits.get(id) : undefined;

  if (!commit) return fail(`fatal: bad revision '${ref}'`);
  if (!state.HEAD) return fail("Make a first commit before this.");
  if ((commit.parentIds?.length ?? 0) > 1) {
    return fail(`error: ${kind} of a merge commit is not supported yet.`);
  }

  const headFiles = treeOf(state, state.HEAD);
  if (changesBetween(headFiles, state.index ?? {}).length > 0) {
    return fail("error: commit or stash your staged changes first.");
  }

  const parentFiles = commits.get(commit.parentId ?? "")?.files ?? {};
  const ownFiles = commit.files ?? {};
  const [base, theirs] =
    kind === "revert" ? [ownFiles, parentFiles] : [parentFiles, ownFiles];
  const label = kind === "revert" ? `parent of ${commit.id}` : commit.id;
  const message =
    kind === "revert" ? `Revert "${commit.message}"` : commit.message;
  const merged = mergeTrees(base, headFiles, theirs, label);

  if (merged.conflicts.length > 0) {
    return startConflict(
      state,
      merged,
      { kind, label, theirs: "", theirFiles: theirs, message },
      `Fix the files, run git add, then git ${kind} --continue (or git ${kind} --abort).`,
    );
  }

  // Commits without files are allowed, to practice with the graph alone
  const hasFiles = Object.keys({ ...base, ...theirs, ...headFiles }).length > 0;
  if (hasFiles && changesBetween(headFiles, merged.files).length === 0) {
    return fail("Nothing to commit: that change makes no difference here.");
  }

  const moved = moveFiles(state, headFiles, merged.files);
  if ("error" in moved) return fail(moved.error);

  const newId = generateCommitId();
  const newState = deepCloneGitState(state);
  Object.assign(newState, moved);
  newState.commits.set(newId, {
    id: newId,
    message,
    parentId: state.HEAD,
    author: "You",
    timestamp: Date.now(),
    branch: state.currentBranch,
    files: merged.files,
  });
  const branch = newState.branches.get(state.currentBranch);
  if (branch) branch.headCommitId = newId;
  newState.HEAD = newId;

  return {
    success: true,
    message: `[${state.currentBranch} ${newId}] ${message}`,
    newState,
  };
}
