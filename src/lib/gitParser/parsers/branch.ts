import type { CommandResult } from "../types";

/**
 * Parses 'branch' command
 * Formats: git branch | git branch <name> | git branch -d <name> | git branch -D <name> | git branch -m [old] <new>
 */
export function parseBranch(parts: string[], rawInput: string): CommandResult {
  if (parts.length === 1) {
    // Just 'git branch' - list branches
    return {
      type: "branch-list",
      rawInput,
    };
  }

  const rawFlag = parts[1];
  const flag = rawFlag.toLowerCase();

  if (rawFlag === "-D") {
    if (parts.length < 3) {
      return {
        error: true,
        message: "Branch name required for deletion",
        rawInput,
      };
    }
    return {
      type: "branch-delete",
      branchName: parts[2],
      force: true,
      rawInput,
    };
  }

  if (flag === "-d" || flag === "--delete") {
    if (parts.length < 3) {
      return {
        error: true,
        message: "Branch name required for deletion",
        rawInput,
      };
    }
    return {
      type: "branch-delete",
      branchName: parts[2],
      force: false,
      rawInput,
    };
  }

  if (flag === "-m" || flag === "--move") {
    const names = parts.slice(2);
    if (names.length < 1 || names.length > 2) {
      return {
        error: true,
        message: "Use git branch -m <new-name>, or git branch -m <old> <new>",
        rawInput,
      };
    }
    return {
      type: "branch-rename",
      branchName: names.length === 2 ? names[0] : undefined,
      newName: names[names.length - 1],
      force: rawFlag === "-M",
      rawInput,
    };
  }

  if (rawFlag.startsWith("-")) {
    return {
      error: true,
      message: `Unsupported branch option: ${rawFlag}`,
      rawInput,
    };
  }

  // Create new branch
  return {
    type: "branch",
    branchName: rawFlag,
    startPoint: parts[2],
    rawInput,
  };
}
