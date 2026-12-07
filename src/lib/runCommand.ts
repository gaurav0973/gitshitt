import { executeCommand } from "./gitExecutor";
import { deepCloneGitState } from "./gitExecutor/deepCloneGitState";
import { executeTeammate } from "./gitExecutor/executeTeammate";
import type { ExecutionResult } from "./gitExecutor/types";
import { type Files, setFile } from "./gitFiles";
import { parseGitCommand } from "./gitParser";
import { smartSplit } from "./gitParser/utils";
import type { GitState } from "./gitState";

const fail = (message: string): ExecutionResult => ({
  success: false,
  message,
});

function withWorkdir(
  state: GitState,
  workdir: Files,
  message: string,
): ExecutionResult {
  const newState = deepCloneGitState(state);
  newState.workdir = workdir;
  return { success: true, message, newState };
}

const HELP = `Git: add, commit (--amend), status, log, branch (-m, -d), checkout,
  switch, merge, rebase, squash, reset, restore, revert, cherry-pick,
  stash, reflog, tag, pull
Files: ls, cat <file>, touch <file>, rm <file>, echo "text" > file
Other: teammate "message" (then git pull), clear, help`;

/** The few shell commands needed to create changes for git to see. */
function runShellCommand(
  input: string,
  state: GitState,
): ExecutionResult | null {
  const [name, ...args] = smartSplit(input);
  const workdir = state.workdir ?? {};
  const path = args[0] ?? "";
  const exists = Object.hasOwn(workdir, path);

  switch (name) {
    case "ls":
      return {
        success: true,
        message: Object.keys(workdir).sort().join("\n") || "(no files)",
      };
    case "cat":
      return exists
        ? { success: true, message: workdir[path] || "(empty file)" }
        : fail(`cat: ${path}: No such file`);
    case "touch":
      return path
        ? withWorkdir(
            state,
            setFile(workdir, path, exists ? workdir[path] : ""),
            `Touched ${path}`,
          )
        : fail("Usage: touch <file>");
    case "rm":
      return exists
        ? withWorkdir(
            state,
            setFile(workdir, path, undefined),
            `Removed ${path}`,
          )
        : fail(`rm: ${path}: No such file`);
    case "echo": {
      const match =
        /^echo\s+("[^"]*"|'[^']*'|[^>]*?)\s*(>>?)\s*([^\s>]+)$/.exec(input);
      if (!match) return fail('Usage: echo "text" > file (or >> to append)');
      const [, raw, operator, target] = match;
      const text = raw.replace(/^(["'])(.*)\1$/, "$2");
      const before = operator === ">>" ? workdir[target] : undefined;
      return withWorkdir(
        state,
        setFile(workdir, target, before ? `${before}\n${text}` : text),
        `Wrote ${target}`,
      );
    }
    case "teammate":
      return path
        ? executeTeammate(
            state,
            path,
            args[1] ? { path: args[1], content: args[2] ?? "" } : undefined,
          )
        : fail('Usage: teammate "message" [file "content"]');
    default:
      return null;
  }
}

export function runCommand(input: string, state: GitState): ExecutionResult {
  const trimmed = input.trim();
  if (trimmed === "help" || trimmed === "git help") {
    return { success: true, message: HELP };
  }
  if (trimmed === "git init") {
    return {
      success: true,
      message: "Nothing to do: this sandbox is already a Git repository.",
    };
  }
  const shell = runShellCommand(trimmed, state);
  if (shell) return shell;

  const parsed = parseGitCommand(trimmed);
  if ("error" in parsed) return fail(parsed.message);

  return executeCommand(parsed, state, { allowFastForwardMerges: false });
}
