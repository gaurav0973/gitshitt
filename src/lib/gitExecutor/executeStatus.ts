import { type Change, changesBetween, treeOf } from "../gitFiles";
import type { GitState } from "../gitState";
import { reachableFrom } from "./reachableFrom";
import type { ExecutionResult } from "./types";

const list = (changes: Change[]) =>
  changes.map((c) => `  ${`${c.kind}:`.padEnd(12)}${c.path}`);

function trackingLine(state: GitState): string | null {
  const upstream = state.tracking?.[state.currentBranch];
  if (!upstream) return null;

  const mine = reachableFrom([state.HEAD], state);
  const theirs = reachableFrom([upstream], state);
  const ahead = [...mine].filter((id) => !theirs.has(id)).length;
  const behind = [...theirs].filter((id) => !mine.has(id)).length;
  const name = `'origin/${state.currentBranch}'`;

  if (ahead && behind) {
    return `Your branch and ${name} have diverged (${ahead} ahead, ${behind} behind).`;
  }
  if (ahead) return `Your branch is ahead of ${name} by ${ahead} commit(s).`;
  if (behind) return `Your branch is behind ${name} by ${behind} commit(s).`;
  return `Your branch is up to date with ${name}.`;
}

/**
 * Execute: git status
 */
export function executeStatus(state: GitState): ExecutionResult {
  const index = state.index ?? {};
  const unmerged = state.merge?.conflicts ?? [];
  const settled = (change: Change) => !unmerged.includes(change.path);
  const unstaged = changesBetween(index, state.workdir ?? {}).filter(settled);
  const staged = changesBetween(treeOf(state, state.HEAD), index).filter(
    settled,
  );
  const modified = unstaged.filter((c) => c.kind !== "new file");
  const untracked = unstaged.filter((c) => c.kind === "new file");

  const lines = [`On branch ${state.currentBranch}`];
  const tracking = trackingLine(state);
  if (tracking) lines.push(tracking);
  if (!state.HEAD) lines.push("No commits yet");

  if (unmerged.length) {
    lines.push(
      "You have unmerged paths.",
      "Unmerged paths:",
      ...unmerged.map((path) => `  both modified: ${path}`),
    );
  } else if (state.merge) {
    const kind = state.merge.kind ?? "merge";
    lines.push(
      kind === "merge"
        ? "All conflicts fixed but you are still merging."
        : `All conflicts fixed. Run git ${kind} --continue.`,
    );
  }

  if (staged.length) lines.push("Changes to be committed:", ...list(staged));
  if (modified.length) {
    lines.push("Changes not staged for commit:", ...list(modified));
  }
  if (untracked.length) {
    lines.push("Untracked files:", ...untracked.map((c) => `  ${c.path}`));
  }
  if (!staged.length && !unstaged.length && !state.merge) {
    lines.push("nothing to commit, working tree clean");
  }

  return { success: true, message: lines.join("\n") };
}
