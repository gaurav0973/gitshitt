import assert from "node:assert/strict";
import { test } from "node:test";
import { indiaDay, startOfIndiaDay } from "../src/lib/day";
import { DEMOS } from "../src/lib/demoCommands";
import { LESSONS, startLesson } from "../src/lib/lessons";
import { mergeText, resolveMarkers } from "../src/lib/lineMerge";
import { withConflictMarkers } from "../src/lib/gitConflicts";
import { createEmptyGitState, type GitState } from "../src/lib/gitState";
import {
  deserializeGitState,
  serializeGitState,
} from "../src/lib/gitStateSerialize";
import { QUESTS } from "../src/lib/questSystem";
import { runCommand } from "../src/lib/runCommand";

const exec = (state: GitState, input: string) => runCommand(input, state);

function run(commands: string[], start = createEmptyGitState()): GitState {
  return commands.reduce((state, command) => {
    const result = exec(state, command);
    assert.ok(result.success, `${command}: ${result.message}`);
    return result.newState ?? state;
  }, start);
}

const head = (state: GitState, branch: string) =>
  state.branches.get(branch)?.headCommitId ?? "";

const history = (state: GitState, branch: string): string[] => {
  const messages: string[] = [];
  let id: string | null = head(state, branch);
  while (id) {
    const commit = state.commits.get(id);
    assert.ok(commit, `dangling commit ${id} on ${branch}`);
    messages.push(commit.message);
    id = commit.parentId;
  }
  return messages;
};

test("git reset without a mode unstages and keeps the files", () => {
  const start = run([
    'echo "a" > a.txt',
    "git add .",
    "git commit -m one",
    'echo "b" > a.txt',
    "git add .",
    "git commit -m two",
  ]);
  const after = run(["git reset HEAD~1"], start);

  assert.deepEqual(history(after, "main"), ["one"]);
  assert.equal(after.index?.["a.txt"], "a");
  assert.equal(after.workdir?.["a.txt"], "b");

  const unstaged = run(['echo "c" > a.txt', "git add .", "git reset"], after);
  assert.equal(unstaged.index?.["a.txt"], "a");
  assert.equal(unstaged.workdir?.["a.txt"], "c");
});

test("help and git init succeed; checking out a commit explains why not", () => {
  const state = run(["git init", "git commit -m one", "git commit -m two"]);
  assert.ok(exec(state, "help").success);

  const result = exec(state, "git checkout HEAD~1");
  assert.equal(result.success, false);
  assert.match(result.message, /git checkout -b <name> HEAD~1/);
});

test("a new day starts at midnight in India", () => {
  const before = new Date("2026-03-01T18:29:00Z");
  const after = new Date("2026-03-01T18:30:00Z");

  assert.equal(indiaDay(after) - indiaDay(before), 1);
  assert.equal(startOfIndiaDay(after).toISOString(), after.toISOString());
});

const TWO_VERSIONS = [
  'echo "a" > a.txt',
  "git add .",
  "git commit -m one",
  'echo "b" > a.txt',
];

test("git restore undoes edits, and --staged only unstages", () => {
  const edited = run([...TWO_VERSIONS, 'echo "new" > new.txt']);
  const restored = run(["git restore ."], edited);
  assert.equal(restored.workdir?.["a.txt"], "a");
  assert.equal(restored.workdir?.["new.txt"], "new");

  const unstaged = run(["git add .", "git restore --staged ."], edited);
  assert.equal(unstaged.index?.["a.txt"], "a");
  assert.equal(unstaged.index?.["new.txt"], undefined);
  assert.equal(unstaged.workdir?.["a.txt"], "b");

  assert.equal(exec(edited, "git restore new.txt").success, false);
});

test("git commit --amend replaces the last commit and keeps its parent", () => {
  const before = run([...TWO_VERSIONS, "git add .", "git commit -m two"]);
  const old = head(before, "main");
  const after = run(
    ['echo "c" > a.txt', "git add .", "git commit --amend --no-edit"],
    before,
  );

  assert.deepEqual(history(after, "main"), ["two", "one"]);
  assert.notEqual(head(after, "main"), old);
  assert.equal(after.commits.has(old), false);
  assert.equal(after.commits.get(after.HEAD)?.files?.["a.txt"], "c");
  assert.match(after.reflog?.[0].action ?? "", /^commit \(amend\)/);

  const renamed = run(['git commit --amend -m "better"'], after);
  assert.deepEqual(history(renamed, "main"), ["better", "one"]);
  // The reflog still finds the commit that was replaced
  assert.deepEqual(history(run([`git reset --hard ${old}`], renamed), "main"), [
    "two",
    "one",
  ]);

  assert.equal(
    exec(createEmptyGitState(), "git commit --amend").success,
    false,
  );
});

test("git branch -m renames a branch but never main", () => {
  const state = run([
    "git commit -m base",
    "git checkout -b featrue",
    "git commit -m work",
  ]);
  const after = run(["git branch -m feature"], state);

  assert.equal(after.currentBranch, "feature");
  assert.equal(after.branches.has("featrue"), false);
  assert.deepEqual(history(after, "feature"), ["work", "base"]);
  assert.equal(after.commits.get(after.HEAD)?.branch, "feature");
  assert.deepEqual(after.reflog, state.reflog);

  assert.equal(exec(after, "git branch -m main trunk").success, false);
  assert.equal(exec(after, "git branch -M main").success, false);
  assert.ok(
    exec(run(["git checkout main"], after), "git branch -M main").success,
  );
});

const DIVERGED = [
  "git commit -m base",
  "git checkout -b feature",
  "git commit -m f1",
  "git commit -m f2",
  "git checkout main",
  "git commit -m m1",
  "git checkout feature",
];

test("rebase creates new commits and leaves other branches alone", () => {
  const before = run([...DIVERGED, "git branch backup"]);
  const oldHead = head(before, "feature");
  const oldParent = before.commits.get(oldHead)?.parentId;
  const after = run(["git rebase main"], before);

  assert.notEqual(head(after, "feature"), oldHead);
  assert.deepEqual(history(after, "feature"), ["f2", "f1", "m1", "base"]);
  assert.equal(head(after, "backup"), oldHead);
  assert.deepEqual(history(after, "backup"), ["f2", "f1", "base"]);
  assert.equal(before.commits.get(oldHead)?.parentId, oldParent);
});

test("rebase drops the old commits when nothing else points at them", () => {
  const before = run(DIVERGED);
  const after = run(["git rebase main"], before);
  assert.equal(after.commits.size, before.commits.size);
  assert.ok(!after.commits.has(head(before, "feature")));
});

test("rebase fast-forwards a branch that has no commits of its own", () => {
  const state = run([
    "git commit -m base",
    "git branch feature",
    "git commit -m m1",
    "git checkout feature",
    "git rebase main",
  ]);
  assert.equal(head(state, "feature"), head(state, "main"));
});

test("squash keeps commits another branch still uses", () => {
  const state = run([...DIVERGED, "git branch backup", "git squash main"]);
  assert.deepEqual(history(state, "backup"), ["f2", "f1", "base"]);
});

test("merging an already merged branch is a no-op", () => {
  const before = run([
    "git commit -m base",
    "git branch old",
    "git commit -m m1",
  ]);
  const result = exec(before, "git merge old");
  assert.match(result.message, /Already up to date/);
  assert.equal((result.newState ?? before).commits.size, 2);
});

test("branch names keep their capital letters", () => {
  const state = run([
    "git commit -m base",
    "git checkout -b Feature",
    "git checkout main",
    "git checkout Feature",
    "git switch main",
    "git switch Feature",
    "git branch Other",
  ]);
  assert.equal(state.currentBranch, "Feature");
  assert.ok(state.branches.has("Other"));
});

test("unknown branch flags do not create branches", () => {
  const state = run(["git commit -m base"]);
  for (const command of ["git branch -a", "git checkout -x", "git switch -x"]) {
    assert.equal(exec(state, command).success, false, command);
  }
});

test("commit flags are not part of the message", () => {
  for (const command of [
    'git commit -m "x y"',
    'git commit -am "x y"',
    'git commit -a -m "x y"',
    'git commit --message="x y"',
    'git commit "x y"',
  ]) {
    assert.deepEqual(history(run([command]), "main"), ["x y"], command);
  }
  const empty = createEmptyGitState();
  assert.equal(exec(empty, "git commit --amend").success, false);
  assert.equal(exec(empty, "git commit -m").success, false);
});

test("a pending squash survives branch commands, and hard reset clears it", () => {
  const pending = run([
    ...DIVERGED,
    "git checkout main",
    "git merge --squash feature",
  ]);
  assert.ok(run(["git branch other", "git tag v1"], pending).pendingSquash);
  assert.ok(!run(["git reset --hard HEAD"], pending).pendingSquash);
});

test("merge quest counts both merge commits and fast-forwards", () => {
  const quest = QUESTS.find((q) => q.id === "the-merge");
  assert.ok(quest);
  const setup = [
    "git commit -m base",
    "git checkout -b feature",
    "git commit -m f1",
    "git checkout main",
  ];
  const before = run(setup);
  assert.equal(quest.checkCompleted(before, run(setup.slice(0, 3))), false);
  assert.equal(
    quest.checkCompleted(run(["git merge feature"], before), before),
    true,
  );

  const diverged = run(["git commit -m m1"], before);
  const merged = run(["git merge feature"], diverged);
  assert.equal(quest.checkCompleted(merged, diverged), true);
});

test("every guided demo still runs cleanly", () => {
  for (const commands of Object.values(DEMOS)) run(commands);
});

const status = (state: GitState) => exec(state, "git status").message;

const TRACKED = ['echo "one" > a.txt', "git add .", "git commit -m base"];

const FEATURE_FILE = [
  ...TRACKED,
  "git checkout -b feature",
  "touch f.txt",
  "git add .",
  "git commit -m f",
  "git checkout main",
];

test("status follows a file from untracked to staged to committed", () => {
  let state = run(['echo "one" > a.txt']);
  assert.match(status(state), /Untracked files:\n {2}a\.txt/);
  assert.equal(exec(state, "git commit -m x").success, false);

  state = run(["git add a.txt"], state);
  assert.match(status(state), /to be committed:\n {2}new file: +a\.txt/);

  state = run(["git commit -m base"], state);
  assert.match(status(state), /working tree clean/);
  assert.equal(exec(state, "git commit -m again").success, false);

  state = run(['echo "two" >> a.txt'], state);
  assert.match(status(state), /not staged for commit:\n {2}modified: +a\.txt/);
  state = run(['git commit -am "second"'], state);
  assert.match(status(state), /working tree clean/);
  assert.equal(exec(state, "cat a.txt").message, "one\ntwo");
  assert.equal(exec(state, "git add missing").success, false);
});

test("files follow the branch, and local changes are not overwritten", () => {
  const state = run([
    ...TRACKED,
    "git checkout -b feature",
    'echo "feature" > a.txt',
    "git commit -am change",
    "git checkout main",
  ]);
  assert.equal(exec(state, "cat a.txt").message, "one");

  const dirty = run(['echo "local" > a.txt'], state);
  assert.equal(exec(dirty, "git checkout feature").success, false);
  assert.equal(exec(dirty, "git merge feature").success, false);
});

test("merge and rebase combine files", () => {
  const setup = [
    ...FEATURE_FILE,
    "touch m.txt",
    "git add .",
    "git commit -m m",
  ];
  const merged = run([...setup, "git merge feature"]);
  assert.equal(exec(merged, "ls").message, "a.txt\nf.txt\nm.txt");
  const rebased = run([...setup, "git checkout feature", "git rebase main"]);
  assert.equal(exec(rebased, "ls").message, "a.txt\nf.txt\nm.txt");
  assert.match(status(rebased), /working tree clean/);
});

const CLASH = [
  ...TRACKED,
  "git checkout -b feature",
  'echo "theirs" > a.txt',
  "git commit -am t",
  "git checkout main",
  'echo "ours" > a.txt',
  "git commit -am o",
];

test("rebase and squash merge refuse conflicts without changing anything", () => {
  const clash = run(CLASH);
  for (const command of ["git rebase feature", "git merge --squash feature"]) {
    const result = exec(clash, command);
    assert.equal(result.success, false, command);
    assert.match(result.message, /CONFLICT.*a\.txt/);
  }
});

test("a conflicting merge writes markers and waits", () => {
  const state = run([...CLASH, "git merge feature"]);
  assert.equal(
    exec(state, "cat a.txt").message,
    "<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> feature",
  );
  assert.deepEqual(state.merge?.conflicts, ["a.txt"]);
  assert.match(status(state), /both modified: a\.txt/);
  for (const command of [
    "git commit -m x",
    "git checkout feature",
    "git merge feature",
    "git pull",
    "git reset --soft HEAD~1",
  ]) {
    assert.equal(exec(state, command).success, false, command);
  }
  assert.match(
    exec(state, "git add a.txt").message,
    /Warning: conflict markers/,
  );
});

test("resolving then committing makes a two-parent merge commit", () => {
  const conflicted = run([...CLASH, "git merge feature"]);
  const state = run(
    ['echo "both" > a.txt', "git add a.txt", "git commit"],
    conflicted,
  );
  const tip = state.commits.get(head(state, "main"));
  assert.deepEqual(tip?.parentIds, [
    head(conflicted, "main"),
    head(conflicted, "feature"),
  ]);
  assert.equal(tip?.message, "Merge branch 'feature' into 'main'");
  assert.equal(state.merge, null);
  assert.match(status(state), /working tree clean/);
});

test("keeping our version still resolves and commits", () => {
  const state = run([
    ...CLASH,
    "git merge feature",
    'echo "ours" > a.txt',
    "git add a.txt",
  ]);
  assert.match(status(state), /All conflicts fixed/);
  assert.equal(run(["git commit"], state).merge, null);
});

test("abort restores the files from before the merge", () => {
  const before = run([...CLASH, "touch loose.txt"]);
  const state = run(["git merge feature", "git merge --abort"], before);
  assert.deepEqual(state.workdir, before.workdir);
  assert.deepEqual(state.index, before.index);
  assert.equal(state.merge, null);
  assert.equal(exec(state, "git merge --abort").success, false);
});

test("a deleted-versus-edited file can be resolved by removing it", () => {
  const state = run([
    ...TRACKED,
    "git checkout -b feature",
    'echo "edited" > a.txt',
    "git commit -am t",
    "git checkout main",
    "rm a.txt",
    "git add .",
    "git commit -m del",
    "git merge feature",
    "rm a.txt",
    "git add a.txt",
    "git commit",
  ]);
  assert.equal(exec(state, "ls").message, "(no files)");
});

test("pull can conflict and be resolved", () => {
  const state = run([
    ...TRACKED,
    'teammate "t" a.txt "theirs"',
    'echo "mine" > a.txt',
    "git commit -am m",
    "git pull",
  ]);
  assert.deepEqual(state.merge?.conflicts, ["a.txt"]);
  assert.deepEqual([...state.branches.keys()], ["main"]);
  const done = run(['echo "x" > a.txt', "git add .", "git commit"], state);
  assert.match(status(done), /ahead of 'origin\/main' by 2/);
});

test("markers surround only the lines that differ", () => {
  assert.equal(
    withConflictMarkers("a\nb\nc", "a\nB\nc", "x"),
    "a\n<<<<<<< HEAD\nb\n=======\nB\n>>>>>>> x\nc",
  );
});

test("a merge in progress survives saving", () => {
  const state = run([...CLASH, "git merge feature"]);
  const json = JSON.stringify(serializeGitState(state));
  assert.deepEqual(deserializeGitState(JSON.parse(json)).merge, state.merge);
});

test("squash merge stages the files, hard reset restores them", () => {
  let state = run([...FEATURE_FILE, "git merge --squash feature"]);
  assert.match(status(state), /new file: +f\.txt/);
  state = run(["git commit -m squashed", "touch loose.txt"], state);
  state = run(["git reset --hard HEAD~1"], state);
  assert.equal(exec(state, "ls").message, "a.txt\nloose.txt");
});

test("pull brings in a teammate's commit", () => {
  let state = run([...TRACKED, 'teammate "their work" t.txt "hi"']);
  assert.equal(state.commits.size, 1);
  assert.equal(exec(state, "ls").message, "a.txt");

  state = run(["git pull origin main"], state);
  assert.deepEqual(history(state, "main"), ["their work", "base"]);
  assert.equal(exec(state, "cat t.txt").message, "hi");
  assert.match(status(state), /up to date with 'origin\/main'/);
  assert.deepEqual([...state.branches.keys()], ["main"]);
  assert.match(exec(state, "git pull").message, /Already up to date/);
});

test("pull after diverging creates a merge commit", () => {
  const state = run([
    "git commit -m base",
    'teammate "theirs"',
    "git commit -m mine",
    "git pull",
  ]);
  assert.equal(state.commits.get(head(state, "main"))?.parentIds?.length, 2);
  assert.match(status(state), /ahead of 'origin\/main' by 2/);
});

test("saved sessions keep files and the remote", () => {
  const state = run([...TRACKED, "touch b.txt", 'teammate "t"']);
  const json = JSON.stringify(serializeGitState(state));
  const loaded = deserializeGitState(JSON.parse(json));
  assert.equal(status(loaded), status(state));
  assert.deepEqual(loaded.remote, state.remote);
});

const FOUR_LINES = [
  "echo one > a.txt",
  "echo two >> a.txt",
  "echo three >> a.txt",
  "echo four >> a.txt",
  "git add .",
  "git commit -m base",
];

/** main edits the first line, feature edits the last one. */
const APART = [
  ...FOUR_LINES,
  "git checkout -b feature",
  "echo one > a.txt",
  "echo two >> a.txt",
  "echo three >> a.txt",
  "echo FOUR >> a.txt",
  "git commit -am theirs",
  "git checkout main",
  "echo ONE > a.txt",
  "echo two >> a.txt",
  "echo three >> a.txt",
  "echo four >> a.txt",
  "git commit -am ours",
];

const read = (state: GitState, path = "a.txt") =>
  exec(state, `cat ${path}`).message;

test("changes to different lines of one file merge cleanly", () => {
  for (const command of ["git merge feature", "git rebase feature"]) {
    const state = run([...APART, command]);
    assert.equal(state.merge ?? null, null, command);
    assert.equal(read(state), "ONE\ntwo\nthree\nFOUR", command);
    assert.match(status(state), /working tree clean/, command);
  }
});

test("line merge: only overlapping or touching changes conflict", () => {
  const base = "a\nb\nc\nd\ne";
  assert.deepEqual(
    mergeText(base, "a\nb\nc\nd\ne\nf", "x\na\nb\nc\nd\ne", "t"),
    {
      text: "x\na\nb\nc\nd\ne\nf",
      conflict: false,
    },
  );
  assert.deepEqual(mergeText(base, "a\nc\nd\ne", "a\nb\nc\nd\nE", "t"), {
    text: "a\nc\nd\nE",
    conflict: false,
  });
  assert.equal(
    mergeText(base, "a\nB\nc\nd\ne", "a\nB\nc\nd\ne", "t").conflict,
    false,
  );
  assert.equal(
    mergeText(base, "a\nB\nc\nd\ne", "a\nb\nC\nd\ne", "t").conflict,
    true,
  );
  assert.equal(
    mergeText(base, "a\nc\nd\ne", "a\nB\nc\nd\ne", "t").conflict,
    true,
  );
});

test("keeping a side keeps the other side's separate changes", () => {
  const { text } = mergeText(
    "a\nb\nc\nd",
    "A\nb\nc\nours",
    "a\nb\nc\ntheirs",
    "t",
  );
  assert.equal(resolveMarkers(text, "ours"), "A\nb\nc\nours");
  assert.equal(resolveMarkers(text, "theirs"), "A\nb\nc\ntheirs");
  assert.equal(resolveMarkers(text, "both"), "A\nb\nc\nours\ntheirs");
});

test("every lesson starts unsolved and its solution solves it", () => {
  for (const lesson of LESSONS) {
    const start = startLesson(lesson);
    assert.equal(lesson.isComplete(start, start), false, lesson.id);
    const solved = run(lesson.solution, start);
    assert.equal(lesson.isComplete(solved, start), true, lesson.id);
  }
});

test("revert adds a commit that undoes an earlier one", () => {
  const state = run([
    ...TRACKED,
    "echo two >> a.txt",
    "git commit -am add",
    "git revert HEAD",
  ]);
  assert.equal(read(state), "one");
  assert.deepEqual(history(state, "main"), ['Revert "add"', "add", "base"]);
  assert.equal(exec(state, "git revert nope").success, false);
});

test("cherry-pick copies one commit, by id as well as by name", () => {
  const before = run(FEATURE_FILE);
  const id = head(before, "feature").toLowerCase();
  const state = run([`git cherry-pick ${id}`], before);
  assert.equal(exec(state, "ls").message, "a.txt\nf.txt");
  assert.notEqual(head(state, "main"), head(before, "feature"));
  assert.equal(state.commits.get(head(state, "main"))?.parentIds, undefined);
  assert.equal(exec(state, "git cherry-pick feature").success, false);
});

test("a conflicting cherry-pick can be continued or aborted", () => {
  const before = run(CLASH);
  const conflicted = run(["git cherry-pick feature"], before);
  assert.deepEqual(conflicted.merge?.conflicts, ["a.txt"]);
  assert.equal(exec(conflicted, "git merge --abort").success, false);
  assert.equal(exec(conflicted, "git cherry-pick --continue").success, false);

  const aborted = run(["git cherry-pick --abort"], conflicted);
  assert.deepEqual(aborted.workdir, before.workdir);

  const done = run(
    ["echo both > a.txt", "git add .", "git cherry-pick --continue"],
    conflicted,
  );
  const tip = done.commits.get(head(done, "main"));
  assert.equal(tip?.message, "t");
  assert.equal(tip?.parentIds, undefined);
  assert.equal(done.merge, null);
});

test("stash puts changes aside and brings them back unstaged", () => {
  const dirty = run([...TRACKED, "echo two >> a.txt", "touch new.txt"]);
  const stashed = run(["git stash"], dirty);
  assert.equal(read(stashed), "one");
  assert.equal(exec(stashed, "ls").message, "a.txt\nnew.txt");
  assert.match(exec(stashed, "git stash list").message, /stash@\{0\}: WIP on/);

  const popped = run(["git stash pop"], stashed);
  assert.equal(read(popped), "one\ntwo");
  assert.match(status(popped), /not staged for commit/);
  assert.equal(popped.stash?.length, 0);

  const all = run(["git stash -u"], dirty);
  assert.equal(exec(all, "ls").message, "a.txt");
  assert.equal(
    exec(run(["git stash pop"], all), "ls").message,
    "a.txt\nnew.txt",
  );
});

test("a conflicting stash pop keeps the entry until dropped", () => {
  const conflicted = run([
    ...TRACKED,
    "echo mine > a.txt",
    "git stash",
    "echo other > a.txt",
    "git commit -am other",
    "git stash pop",
  ]);
  assert.equal(conflicted.merge?.kind, "stash");
  assert.equal(conflicted.stash?.length, 1);
  const done = run(["echo both > a.txt", "git add a.txt"], conflicted);
  assert.equal(done.merge, null);
  assert.equal(run(["git stash drop"], done).stash?.length, 0);
});

test("reflog finds commits removed by reset, and a saved session keeps it", () => {
  const before = run([...TRACKED, "echo two >> a.txt", "git commit -am two"]);
  const lost = head(before, "main");
  const reset = run(["git reset --hard HEAD~1"], before);
  assert.ok(!reset.commits.has(lost));
  assert.match(exec(reset, "git reflog").message, new RegExp(`${lost} HEAD@`));

  const loaded = deserializeGitState(
    JSON.parse(JSON.stringify(serializeGitState(reset))),
  );
  const rescued = run([`git branch rescue ${lost}`], loaded);
  assert.equal(head(rescued, "rescue"), lost);
  assert.deepEqual(history(rescued, "rescue"), ["two", "base"]);
  assert.equal(read(run(["git checkout rescue"], rescued)), "one\ntwo");
});
