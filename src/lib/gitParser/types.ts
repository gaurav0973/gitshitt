/**
 * Git Parser Types
 * Shared type definitions for git command parsing
 */

export type GitCommandType =
  | "commit"
  | "add"
  | "branch"
  | "branch-delete"
  | "branch-list"
  | "branch-rename"
  | "restore"
  | "checkout"
  | "switch"
  | "merge"
  | "merge-abort"
  | "rebase"
  | "squash"
  | "reset"
  | "tag"
  | "pull"
  | "log"
  | "status"
  | "cherry-pick"
  | "revert"
  | "continue"
  | "abort"
  | "stash"
  | "reflog";

export interface ParsedCommand {
  type: GitCommandType;
  message?: string;
  branchName?: string;
  newName?: string;
  amend?: boolean;
  staged?: boolean;
  targetBranch?: string;
  oneline?: boolean;
  resetMode?: "--hard" | "--soft" | "--mixed";
  resetTarget?: string;
  force?: boolean;
  all?: boolean;
  createBranch?: boolean;
  squash?: boolean;
  paths?: string[];
  remoteName?: string;
  remoteBranch?: string;
  ref?: string;
  startPoint?: string;
  operation?: "merge" | "cherry-pick" | "revert";
  stashAction?: "push" | "list" | "pop" | "apply" | "drop";
  stashIndex?: number;
  includeUntracked?: boolean;
  rawInput: string;
}

export interface ParseError {
  error: true;
  message: string;
  rawInput: string;
}

export type CommandResult = ParsedCommand | ParseError;
