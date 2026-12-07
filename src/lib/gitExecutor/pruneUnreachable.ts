import type { GitState } from "../gitState";
import { reachableFrom } from "./reachableFrom";

/**
 * Drop commits that no branch or tag can reach. Mutates the given state,
 * so only pass a freshly cloned one.
 */
export function pruneUnreachable(state: GitState): void {
  const tips = [
    ...Array.from(state.branches.values(), (branch) => branch.headCommitId),
    ...Array.from(state.tags.values(), (tag) => tag.commitId),
    ...Object.values(state.tracking ?? {}),
    ...(state.merge ? [state.merge.theirs] : []),
  ];
  const reachable = reachableFrom(tips, state);

  state.commits = new Map(
    Array.from(state.commits).filter(([id]) => reachable.has(id)),
  );
}
