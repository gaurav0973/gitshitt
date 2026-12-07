import type { GitState } from "../gitState";

/**
 * All commits reachable from the given tips, ordered parents before children.
 */
export function reachableFrom(tips: string[], state: GitState): Set<string> {
  const ordered = new Set<string>();
  const seen = new Set<string>();

  const visit = (id: string) => {
    const commit = state.commits.get(id);
    if (!commit || seen.has(id)) return;
    seen.add(id);

    const parentIds =
      commit.parentIds ?? (commit.parentId ? [commit.parentId] : []);
    for (const parentId of parentIds) visit(parentId);

    ordered.add(id);
  };

  for (const tip of tips) visit(tip);
  return ordered;
}
