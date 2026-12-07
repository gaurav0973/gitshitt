import type { CommandResult } from "../types";

/**
 * Parses 'switch' command
 * Formats: git switch <branch> | git switch -c <branch>
 */
export function parseSwitch(parts: string[], rawInput: string): CommandResult {
  if (parts.length < 2) {
    return {
      error: true,
      message: "Branch name required for switch",
      rawInput,
    };
  }

  const flag = parts[1].toLowerCase();

  if (flag === "-c") {
    if (parts.length < 3) {
      return {
        error: true,
        message: "Branch name required for switch -c",
        rawInput,
      };
    }
    return {
      type: "switch",
      branchName: parts[2],
      createBranch: true,
      startPoint: parts[3],
      rawInput,
    };
  }

  if (flag.startsWith("-")) {
    return {
      error: true,
      message: `Unsupported switch option: ${parts[1]}`,
      rawInput,
    };
  }

  return {
    type: "switch",
    branchName: parts[1],
    createBranch: false,
    rawInput,
  };
}
