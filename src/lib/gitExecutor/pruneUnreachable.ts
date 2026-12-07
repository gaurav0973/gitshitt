import type { GitState } from "../gitState";
import { reachableFrom } from "./reachableFrom";

/**
 * Hide commits that no branch or tag can reach. They move to `lost`, where
 * the reflog can still find them. Mutates the given state, so only pass a
 * freshly cloned one.
 */
export function pruneUnreachable(state: GitState): void {
  const tips = [
    ...Array.from(state.branches.values(), (branch) => branch.headCommitId),
    ...Array.from(state.tags.values(), (tag) => tag.commitId),
    ...Object.values(state.tracking ?? {}),
    ...(state.merge ? [state.merge.theirs] : []),
  ];
  const reachable = reachableFrom(tips, state);

  const commits = Array.from(state.commits);
  state.lost = {
    ...state.lost,
    ...Object.fromEntries(commits.filter(([id]) => !reachable.has(id))),
  };
  state.commits = new Map(commits.filter(([id]) => reachable.has(id)));
}
