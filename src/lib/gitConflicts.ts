/**
 * Merge conflicts: the markers written into files, and the editor's actions.
 */
import { deepCloneGitState } from "./gitExecutor/deepCloneGitState";
import { type Files, setFile } from "./gitFiles";
import type { GitState } from "./gitState";

const MARKER = /^(<{7}|={7}$|>{7})/m;

export function hasConflictMarkers(content: string): boolean {
  return MARKER.test(content);
}

const toLines = (content: string | undefined) =>
  content === undefined || content === "" ? [] : content.split("\n");

/**
 * Both versions of a file with git-style markers. Lines shared at the start
 * and end stay outside the markers.
 */
export function withConflictMarkers(
  ours: string | undefined,
  theirs: string | undefined,
  label: string,
): string {
  const a = toLines(ours);
  const b = toLines(theirs);
  const shortest = Math.min(a.length, b.length);

  let start = 0;
  while (start < shortest && a[start] === b[start]) start++;

  let end = 0;
  while (
    end < shortest - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end++;
  }

  return [
    ...a.slice(0, start),
    "<<<<<<< HEAD",
    ...a.slice(start, a.length - end),
    "=======",
    ...b.slice(start, b.length - end),
    `>>>>>>> ${label}`,
    ...a.slice(a.length - end),
  ].join("\n");
}

/** The two sides of a conflicted file. Undefined means the side deleted it. */
export function conflictSides(state: GitState, path: string) {
  const read = (commitId: string): string | undefined => {
    const files: Files = state.commits.get(commitId)?.files ?? {};
    return files[path];
  };
  return {
    ours: read(state.HEAD),
    theirs: read(state.merge?.theirs ?? ""),
  };
}

/** Replace a file in the working directory (undefined deletes it). */
export function writeFile(
  state: GitState,
  path: string,
  content: string | undefined,
): GitState {
  const newState = deepCloneGitState(state);
  newState.workdir = setFile(state.workdir ?? {}, path, content);
  return newState;
}
