import type { CommandResult } from "../types";

/**
 * Parses 'pull' command
 * Formats: git pull origin main
 */
export function parsePull(parts: string[], rawInput: string): CommandResult {
  if (parts.length > 3 || parts.slice(1).some((p) => p.startsWith("-"))) {
    return {
      error: true,
      message: "Use git pull, or git pull origin <branch>",
      rawInput,
    };
  }

  return {
    type: "pull",
    remoteName: parts[1],
    remoteBranch: parts[2],
    rawInput,
  };
}

/**
 * Parses 'rebase' command
 * Format: git rebase <branch>
 */
export function parseRebase(parts: string[], rawInput: string): CommandResult {
  if (parts.length < 2) {
    return {
      error: true,
      message: "Branch name required for rebase",
      rawInput,
    };
  }

  return {
    type: "rebase",
    targetBranch: parts[1],
    rawInput,
  };
}

/**
 * Parses 'squash' command
 * Format: git squash <branch>
 * Squashes all commits since branching from target branch into one commit
 */
export function parseSquash(parts: string[], rawInput: string): CommandResult {
  if (parts.length < 2) {
    return {
      error: true,
      message: "Branch name required for squash",
      rawInput,
    };
  }

  return {
    type: "squash",
    targetBranch: parts[1],
    rawInput,
  };
}

/**
 * Parses 'reset' command
 * Formats: git reset [--hard|--soft|--mixed] [target]
 * Without a mode it is --mixed; without a target it is HEAD.
 */
export function parseReset(parts: string[], rawInput: string): CommandResult {
  const args = parts.slice(1);
  const flag = args[0]?.startsWith("-") ? args.shift() : "--mixed";

  if (flag !== "--hard" && flag !== "--soft" && flag !== "--mixed") {
    return {
      error: true,
      message: "Reset mode must be --hard, --soft or --mixed",
      rawInput,
    };
  }

  if (args.length > 1) {
    return {
      error: true,
      message: "Use git reset [--hard|--soft] <commit>",
      rawInput,
    };
  }

  return {
    type: "reset",
    resetMode: flag,
    resetTarget: args[0] ?? "HEAD",
    rawInput,
  };
}

/**
 * Parses 'tag' command
 * Formats: git tag <tag-name>
 */
export function parseTag(parts: string[], rawInput: string): CommandResult {
  if (parts.length < 2) {
    return {
      error: true,
      message: "Tag name required",
      rawInput,
    };
  }

  return {
    type: "tag",
    message: parts[1],
    rawInput,
  };
}

/**
 * Parses 'log' command
 * Formats: git log
 */
export function parseLog(parts: string[], rawInput: string): CommandResult {
  if (parts.length === 1) {
    return {
      type: "log",
      oneline: false,
      rawInput,
    };
  }

  if (parts.length === 2 && parts[1] === "--oneline") {
    return {
      type: "log",
      oneline: true,
      rawInput,
    };
  }

  return {
    error: true,
    message: "Unsupported log option. Use 'git log' or 'git log --oneline'",
    rawInput,
  };
}

/**
 * Parses 'status' command
 * Formats: git status
 */
export function parseStatus(parts: string[], rawInput: string): CommandResult {
  return {
    type: "status",
    rawInput,
  };
}
