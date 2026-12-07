import type { Commit, GitState } from "../gitState";
import { reachableFrom } from "./reachableFrom";

/** Visible commits plus the ones only the reflog still remembers. */
export function allCommits(state: GitState): Map<string, Commit> {
  return new Map([...Object.entries(state.lost ?? {}), ...state.commits]);
}

const parentOf = (commit: Commit | undefined): string | null =>
  commit?.parentIds?.[0] ?? commit?.parentId ?? null;

/**
 * Turn HEAD, HEAD~2, HEAD@{1}, a branch, a tag or a commit id (or any of
 * them followed by ~n or ^) into a commit id.
 */
export function resolveRef(state: GitState, ref: string): string | null {
  const [, name = "", steps = ""] = /^(.*?)((?:~\d*|\^)*)$/.exec(ref) ?? [];
  const commits = allCommits(state);
  const entry = /^HEAD@\{(\d+)\}$/.exec(name);

  let id: string | null = null;
  if (name === "HEAD") id = state.HEAD;
  else if (entry) id = state.reflog?.[Number(entry[1])]?.id ?? null;
  else if (state.branches.has(name)) {
    id = state.branches.get(name)?.headCommitId ?? null;
  } else if (state.tags.has(name)) {
    id = state.tags.get(name)?.commitId ?? null;
  } else if (name.length >= 4) {
    const found = [...commits.keys()].filter((key) =>
      key.startsWith(name.toUpperCase()),
    );
    if (found.length === 1) id = found[0];
  }

  for (const [step] of steps.matchAll(/~\d*|\^/g)) {
    const times = step === "^" || step === "~" ? 1 : Number(step.slice(1));
    for (let i = 0; i < times && id; i++) id = parentOf(commits.get(id));
  }

  return id && commits.has(id) ? id : null;
}

/**
 * Bring a commit and its history back into view. Mutates the given state,
 * so only pass a freshly cloned one.
 */
export function restoreCommits(state: GitState, id: string): void {
  const commits = allCommits(state);
  const lost = { ...state.lost };
  for (const found of reachableFrom([id], { ...state, commits })) {
    const commit = commits.get(found);
    if (commit) state.commits.set(found, commit);
    delete lost[found];
  }
  state.lost = lost;
}
