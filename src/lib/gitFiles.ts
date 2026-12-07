/**
 * The simulated file system: a flat map of file name to content.
 * Snapshots are never mutated, only replaced.
 */
import type { GitState } from "./gitState";
import { mergeText, withConflictMarkers } from "./lineMerge";

export type Files = Record<string, string>;

export interface Change {
  path: string;
  kind: "new file" | "modified" | "deleted";
}

export function treeOf(state: GitState, commitId: string): Files {
  return state.commits.get(commitId)?.files ?? {};
}

const allPaths = (...trees: Files[]): string[] =>
  Array.from(new Set(trees.flatMap((tree) => Object.keys(tree)))).sort();

export function changesBetween(from: Files, to: Files): Change[] {
  return allPaths(from, to)
    .filter((path) => from[path] !== to[path])
    .map((path) => ({
      path,
      kind:
        from[path] === undefined
          ? "new file"
          : to[path] === undefined
            ? "deleted"
            : "modified",
    }));
}

export function setFile(
  files: Files,
  path: string,
  content: string | undefined,
): Files {
  const next = { ...files };
  if (content === undefined) delete next[path];
  else next[path] = content;
  return next;
}

/**
 * Three-way merge of two snapshots. A file changed on both sides is merged
 * line by line; `marked` holds the files that still conflict, with markers.
 */
export function mergeTrees(
  base: Files,
  ours: Files,
  theirs: Files,
  label = "theirs",
) {
  let files: Files = { ...ours };
  const conflicts: string[] = [];
  const marked: Files = {};

  for (const path of allPaths(base, ours, theirs)) {
    const mine = ours[path];
    const other = theirs[path];
    if (other === base[path] || other === mine) continue;
    if (mine === base[path]) {
      files = setFile(files, path, other);
      continue;
    }

    // One side deleted the file: there are no lines to merge
    if (mine === undefined || other === undefined) {
      marked[path] = withConflictMarkers(mine, other, label);
    } else {
      const merged = mergeText(base[path], mine, other, label);
      if (!merged.conflict) {
        files = setFile(files, path, merged.text);
        continue;
      }
      marked[path] = merged.text;
    }
    conflicts.push(path);
  }

  return { files, conflicts, marked };
}

export function conflictMessage(conflicts: string[], action: string): string {
  const lines = conflicts.map(
    (path) => `CONFLICT (content): Merge conflict in ${path}`,
  );
  return [
    ...lines,
    `Resolving conflicts in a ${action} is not supported yet, so nothing was changed. Use git merge instead.`,
  ].join("\n");
}

/**
 * Update the index and working directory when HEAD moves between snapshots.
 * Like git, refuses to overwrite files that have uncommitted changes.
 */
export function moveFiles(
  state: GitState,
  from: Files,
  to: Files,
): { index: Files; workdir: Files } | { error: string } {
  let index = state.index ?? {};
  let workdir = state.workdir ?? {};
  const blocked: string[] = [];

  for (const { path } of changesBetween(from, to)) {
    if (index[path] !== from[path] || workdir[path] !== from[path]) {
      blocked.push(path);
    }
    index = setFile(index, path, to[path]);
    workdir = setFile(workdir, path, to[path]);
  }

  if (blocked.length > 0) {
    return {
      error: `error: Your local changes to these files would be overwritten:\n  ${blocked.join("\n  ")}\nCommit them first.`,
    };
  }

  return { index, workdir };
}
