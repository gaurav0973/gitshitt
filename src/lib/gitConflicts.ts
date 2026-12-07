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

export { resolveMarkers, withConflictMarkers } from "./lineMerge";

/** The two sides of a conflicted file. Undefined means the side deleted it. */
export function conflictSides(state: GitState, path: string) {
  const read = (commitId: string): string | undefined => {
    const files: Files = state.commits.get(commitId)?.files ?? {};
    return files[path];
  };
  const theirFiles = state.merge?.theirFiles;
  return {
    ours: read(state.HEAD),
    theirs: theirFiles ? theirFiles[path] : read(state.merge?.theirs ?? ""),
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
