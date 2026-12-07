import type { CommandResult } from "../types";

/**
 * Parses 'restore' command
 * Formats: git restore <path>... | git restore --staged <path>...
 */
export function parseRestore(parts: string[], rawInput: string): CommandResult {
  const args = parts.slice(1);
  const unknown = args.find((a) => a.startsWith("-") && a !== "--staged");
  const paths = args.filter((a) => !a.startsWith("-"));

  if (unknown || paths.length === 0) {
    return {
      error: true,
      message: "Use git restore <file>, or git restore --staged <file>",
      rawInput,
    };
  }

  return {
    type: "restore",
    paths,
    staged: args.includes("--staged"),
    rawInput,
  };
}
