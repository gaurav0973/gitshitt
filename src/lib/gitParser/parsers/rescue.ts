import type { CommandResult } from "../types";

const error = (message: string, rawInput: string): CommandResult => ({
  error: true,
  message,
  rawInput,
});

/**
 * Formats: git revert <commit> | git cherry-pick <commit>, and
 * --continue / --abort for either one.
 */
export function parsePick(
  type: "cherry-pick" | "revert",
  parts: string[],
  rawInput: string,
): CommandResult {
  const args = parts.slice(1).filter((arg) => arg !== "--no-edit");
  const [first] = args;

  if (args.length === 1 && (first === "--continue" || first === "--abort")) {
    return {
      type: first === "--abort" ? "abort" : "continue",
      operation: type,
      rawInput,
    };
  }

  if (args.length !== 1 || first.startsWith("-")) {
    return error(`Use git ${type} <commit>, one commit at a time`, rawInput);
  }

  return { type, ref: first, rawInput };
}

/** Formats: git stash [push] [-u] [-m msg] | list | pop | apply | drop */
export function parseStash(parts: string[], rawInput: string): CommandResult {
  const named = parts[1] !== undefined && !parts[1].startsWith("-");
  const action = named ? parts[1] : "push";
  const args = parts.slice(named ? 2 : 1);
  const usage = "Use git stash [-u] [-m msg], or git stash list|pop|apply|drop";

  if (action === "push") {
    let includeUntracked = false;
    let message: string | undefined;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "-u" || args[i] === "--include-untracked") {
        includeUntracked = true;
      } else if (args[i] === "-m" && args[i + 1]) {
        i++;
        message = args[i];
      } else {
        return error(usage, rawInput);
      }
    }
    return {
      type: "stash",
      stashAction: "push",
      includeUntracked,
      message,
      rawInput,
    };
  }

  if (action === "list" && args.length === 0) {
    return { type: "stash", stashAction: "list", rawInput };
  }

  if (action === "pop" || action === "apply" || action === "drop") {
    const match = /^(?:stash@\{(\d+)\}|(\d+))$/.exec(args[0] ?? "0");
    if (args.length > 1 || !match) return error(usage, rawInput);
    return {
      type: "stash",
      stashAction: action,
      stashIndex: Number(match[1] ?? match[2]),
      rawInput,
    };
  }

  return error(usage, rawInput);
}
