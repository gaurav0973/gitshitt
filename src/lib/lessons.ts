/**
 * "Rescue my repo" lessons. Each one is data: commands that build the broken
 * repo, a goal, hints, and a check. To add a lesson, add an entry here.
 */
import { isAncestor } from "./gitExecutor/isAncestor";
import { resolveRef } from "./gitExecutor/refs";
import { treeOf } from "./gitFiles";
import { createEmptyGitState, type GitState } from "./gitState";
import { runCommand } from "./runCommand";

export interface Lesson {
  id: string;
  title: string;
  goal: string;
  setup: string[];
  /** Shown one at a time, from a nudge to the answer. */
  hints: string[];
  /** One way to solve it; the tests run this. */
  solution: string[];
  isComplete: (state: GitState, start: GitState) => boolean;
}

const lines = (state: GitState, commitId: string, path: string) =>
  treeOf(state, commitId)[path]?.split("\n") ?? [];

const tipOf = (state: GitState, branch: string) =>
  state.branches.get(branch)?.headCommitId ?? "";

export const LESSONS: Lesson[] = [
  {
    id: "revert",
    title: "Undo a bad commit",
    goal: "A commit added a BUG line to app.txt, and your teammates already have it. Undo that change on main without removing any history.",
    setup: [
      'echo "login works" > app.txt',
      "git add .",
      'git commit -m "Add app"',
      'echo "BUG" >> app.txt',
      'git commit -am "Add search"',
      'echo "release notes" > notes.txt',
      "git add .",
      'git commit -m "Add notes"',
    ],
    hints: [
      "git reset would rewrite shared history. Look for a command that adds a new commit doing the opposite.",
      "Find the bad commit with git log --oneline. It is one before the latest.",
      "git revert HEAD~1",
    ],
    solution: ["git revert HEAD~1"],
    isComplete: (state, start) => {
      const bad = resolveRef(start, "HEAD~1") ?? "";
      const tip = tipOf(state, "main");
      return (
        isAncestor(bad, tip, state) &&
        !lines(state, tip, "app.txt").includes("BUG") &&
        lines(state, tip, "notes.txt").length > 0
      );
    },
  },
  {
    id: "reflog",
    title: "Get back lost commits",
    goal: "Someone ran git reset --hard HEAD~2 on main and two commits vanished from the graph. Bring them back.",
    setup: [
      'echo "plan" > plan.txt',
      "git add .",
      'git commit -m "Add plan"',
      'echo "report" > report.txt',
      "git add .",
      'git commit -m "Write report"',
      'echo "numbers" >> report.txt',
      'git commit -am "Add numbers"',
      "git reset --hard HEAD~2",
    ],
    hints: [
      "Git keeps a diary of everywhere HEAD has been. Try git reflog.",
      "HEAD@{1} is where HEAD was just before the reset.",
      "git reset --hard HEAD@{1}",
    ],
    solution: ["git reflog", "git reset --hard HEAD@{1}"],
    isComplete: (state, start) =>
      isAncestor(start.reflog?.[1]?.id ?? "", tipOf(state, "main"), state),
  },
  {
    id: "cherry-pick",
    title: "Take just one commit",
    goal: "The feature branch fixes a wrong price, but its redesign is not ready. Bring only the price fix to main.",
    setup: [
      'echo "price: 100" > shop.txt',
      "git add .",
      'git commit -m "Add shop"',
      "git checkout -b feature",
      'echo "new layout" > design.txt',
      "git add .",
      'git commit -m "Start redesign"',
      'echo "price: 10" > shop.txt',
      'git commit -am "Fix wrong price"',
      'echo "banner" >> design.txt',
      'git commit -am "Add banner"',
      "git checkout main",
    ],
    hints: [
      "Merging would bring everything. You want to copy a single commit.",
      "See the feature commits with git checkout feature, then git log --oneline. Come back to main afterwards.",
      "git cherry-pick feature~1",
    ],
    solution: ["git cherry-pick feature~1"],
    isComplete: (state) => {
      const tip = tipOf(state, "main");
      return (
        lines(state, tip, "shop.txt").join() === "price: 10" &&
        treeOf(state, tip)["design.txt"] === undefined
      );
    },
  },
  {
    id: "stash",
    title: "Park unfinished work",
    goal: "You are halfway through a change on feature when main needs an urgent fix. Commit a fix on main, then return to feature with your unfinished work still uncommitted.",
    setup: [
      'echo "version 1" > app.txt',
      "git add .",
      'git commit -m "Add app"',
      "git checkout -b feature",
      'echo "search box" >> app.txt',
      'git commit -am "Start search"',
      'echo "half finished" >> app.txt',
    ],
    hints: [
      "git checkout main refuses, because it would overwrite your edit. Put the edit aside first with git stash.",
      'On main: echo "fix" > fix.txt, git add ., git commit -m "Urgent fix".',
      "Then git checkout feature and git stash pop.",
    ],
    solution: [
      "git stash",
      "git checkout main",
      'echo "fix" > fix.txt',
      "git add .",
      'git commit -m "Urgent fix"',
      "git checkout feature",
      "git stash pop",
    ],
    isComplete: (state, start) => {
      const tip = tipOf(state, "main");
      const before = tipOf(start, "main");
      return (
        state.currentBranch === "feature" &&
        tip !== before &&
        isAncestor(before, tip, state) &&
        !lines(state, tip, "app.txt").includes("half finished") &&
        !lines(state, state.HEAD, "app.txt").includes("half finished") &&
        (state.workdir?.["app.txt"]?.includes("half finished") ?? false) &&
        !state.stash?.length
      );
    },
  },
];

/** Build the starting repo for a lesson. */
export function startLesson(lesson: Lesson): GitState {
  return lesson.setup.reduce((state, command) => {
    const result = runCommand(command, state);
    if (!result.success) {
      throw new Error(`Lesson ${lesson.id}: ${command}: ${result.message}`);
    }
    return result.newState ?? state;
  }, createEmptyGitState());
}
