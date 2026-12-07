import type { CommandResult } from "../types";

/**
 * Parses 'commit' command
 * Formats: git commit -m "message" | git commit "message" | git commit -m "message" -b <branch>
 */
export function parseCommit(parts: string[], rawInput: string): CommandResult {
  const messages: string[] = [];
  const words: string[] = [];
  let branchName: string | undefined;
  let all = false;

  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];

    if (part === "-a" || part === "-am" || part === "--all") all = true;

    if (part === "-m" || part === "-am" || part === "--message") {
      if (parts[i + 1] !== undefined) messages.push(parts[++i]);
    } else if (part.startsWith("--message=")) {
      messages.push(part.slice("--message=".length));
    } else if (part === "-b") {
      branchName = parts[++i];
    } else if (part === "-a" || part === "--all") {
      // Handled above
    } else if (part.startsWith("-")) {
      return {
        error: true,
        message: `Unsupported commit option: ${part}`,
        rawInput,
      };
    } else {
      words.push(part);
    }
  }

  // Without -m, treat the remaining words as the message
  const message = messages.length ? messages.join(" ") : words.join(" ");

  // An empty message is only valid when concluding a merge
  return {
    type: "commit",
    message,
    branchName,
    all,
    rawInput,
  };
}
