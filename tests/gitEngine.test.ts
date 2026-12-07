import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMOS } from "../src/lib/demoCommands";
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
