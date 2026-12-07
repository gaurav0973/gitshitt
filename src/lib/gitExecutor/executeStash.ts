import {
  changesBetween,
  type Files,
  mergeTrees,
  moveFiles,
  setFile,
  treeOf,
} from "../gitFiles";
import type { ParsedCommand } from "../gitParser";
import type { GitState, StashEntry } from "../gitState";
import { deepCloneGitState } from "./deepCloneGitState";
import { startConflict } from "./startConflict";
import type { ExecutionResult } from "./types";

const fail = (message: string): ExecutionResult => ({
  success: false,
  message,
});

/** Execute: git stash [push|list|pop|apply|drop] */
export function executeStash(
  command: ParsedCommand,
  state: GitState,
): ExecutionResult {
  const entries = state.stash ?? [];
  const action = command.stashAction ?? "push";

  if (action === "push") return push(command, state);

  if (action === "list") {
    return {
      success: true,
      message:
        entries
          .map((entry, i) => `stash@{${i}}: ${entry.message}`)
          .join("\n") || "(no stash entries)",
    };
  }

  const position = command.stashIndex ?? 0;
  const entry = entries[position];
  if (!entry) return fail(`error: stash@{${position}} does not exist`);
  const rest = entries.filter((_, i) => i !== position);

  if (action === "drop") {
    const newState = deepCloneGitState(state);
    newState.stash = rest;
    return {
      success: true,
      message: `Dropped stash@{${position}}`,
      newState,
    };
  }

  const result = apply(entry, state);
  // Like git, a pop that hits a conflict keeps the entry
  if (action === "pop" && result.newState && !result.newState.merge) {
    result.newState.stash = rest;
    result.message += `\nDropped stash@{${position}}`;
  }
  return result;
}

function push(command: ParsedCommand, state: GitState): ExecutionResult {
  if (!state.HEAD) return fail("Make a first commit before this.");

  const headFiles = treeOf(state, state.HEAD);
  const index = state.index ?? {};
  const tracked: Files = {};
  const untracked: Files = {};

  for (const [path, content] of Object.entries(state.workdir ?? {})) {
    const known = Object.hasOwn(index, path) || Object.hasOwn(headFiles, path);
    (known ? tracked : untracked)[path] = content;
  }

  const saved = command.includeUntracked ? untracked : {};
  const kept = command.includeUntracked ? {} : untracked;
  if (
    changesBetween(headFiles, tracked).length === 0 &&
    Object.keys(saved).length === 0
  ) {
    return {
      success: true,
      message: Object.keys(untracked).length
        ? "No local changes to save (new files need git stash -u)"
        : "No local changes to save",
    };
  }

  const tip = state.commits.get(state.HEAD);
  const message = command.message
    ? `On ${state.currentBranch}: ${command.message}`
    : `WIP on ${state.currentBranch}: ${state.HEAD} ${tip?.message ?? ""}`;

  const newState = deepCloneGitState(state);
  newState.stash = [
    { message, base: headFiles, files: tracked, untracked: saved },
    ...(state.stash ?? []),
  ];
  newState.index = headFiles;
  newState.workdir = { ...kept, ...headFiles };
  newState.pendingSquash = null;

  return {
    success: true,
    message: `Saved working directory: ${message}`,
    newState,
  };
}

function apply(entry: StashEntry, state: GitState): ExecutionResult {
  const headFiles = treeOf(state, state.HEAD);
  const workdir = state.workdir ?? {};

  const clash = Object.keys(entry.untracked).filter(
    (path) =>
      Object.hasOwn(workdir, path) && workdir[path] !== entry.untracked[path],
  );
  if (clash.length) {
    return fail(`error: these files already exist: ${clash.join(", ")}`);
  }

  const merged = mergeTrees(
    entry.base,
    headFiles,
    entry.files,
    "Stashed changes",
  );

  if (merged.conflicts.length > 0) {
    const result = startConflict(
      state,
      merged,
      {
        kind: "stash",
        label: "Stashed changes",
        theirs: "",
        theirFiles: entry.files,
      },
      "Fix the files and run git add. The stash entry is kept; remove it with git stash drop.",
    );
    if (result.newState) {
      result.newState.workdir = {
        ...result.newState.workdir,
        ...entry.untracked,
      };
    }
    return result;
  }

  const moved = moveFiles(state, headFiles, merged.files);
  if ("error" in moved) return fail(moved.error);

  // Restored edits come back unstaged; brand new files stay staged
  let index = moved.index;
  for (const { path, kind } of changesBetween(headFiles, merged.files)) {
    if (kind !== "new file") index = setFile(index, path, headFiles[path]);
  }

  const newState = deepCloneGitState(state);
  newState.index = index;
  newState.workdir = { ...moved.workdir, ...entry.untracked };

  return {
    success: true,
    message: `Restored: ${entry.message}`,
    newState,
  };
}
