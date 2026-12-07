# gitshitt

### Learn and Practice Git without losing your shit.

gitshitt is an interactive Next.js app for learning and practicing Git workflows visually. It combines a terminal-style command runner with a live commit graph so you can step through branching, merging, rebasing, tagging, resetting, and related operations and immediately see how the repository state changes — without touching a real repo.

## Screenshot

![gitshitt screenshot](public/Example.PNG)

Interactive terminal and live commit graph in the presentation preset.

## What It Does

- Executes Git-like commands inside the browser.
- Renders a live SVG commit graph with branches, merges, tags, and HEAD state.
- Includes guided demo flows for merges, rebases, tags, resets, and branching scenarios.
- Lets you tune graph presentation settings for demos and recordings.
- Includes a presentation preset for a larger, more readable default experience.

## Implemented Commands

- `git add <path>`
- `git commit -m "message"`
- `git branch`
- `git branch <name>`
- `git branch -d <name>`
- `git branch -D <name>`
- `git checkout <branch>`
- `git checkout -b <branch>`
- `git switch <branch>`
- `git switch -c <branch>`
- `git merge <branch>`
- `git merge --squash <branch>`
- `git rebase <branch>`
- `git squash <branch>`
- `git tag <name>`
- `git log`
- `git log --oneline`
- `git reset --hard <commit>`
- `git reset --soft <commit>`
- `git revert <commit>`
- `git cherry-pick <commit>`
- `git stash` (`-u`, `-m`), `git stash list|pop|apply|drop`
- `git reflog`
- `git status`
- `git pull` / `git pull origin <branch>`
- `git commit -am "message"`

Sandbox file commands: `echo "text" > file`, `echo "text" >> file`, `touch`, `rm`, `ls`, `cat`.
`teammate "message" [file "content"]` adds a commit on the simulated `origin`, so there is something to pull.

- `git merge --abort`

A conflicting `git merge` or `git pull` writes conflict markers into the file. Resolve it, then run `git add` and `git commit`. Pro users also get a visual editor. Try the "Merge Conflict" demo.

Merging is line by line: changes to different parts of one file combine, and only overlapping or touching changes conflict.

`git cherry-pick`, `git revert` and `git stash pop` can conflict too. Finish with `git <command> --continue` or `--abort`; after a stash conflict, `git add` is enough.

Conflicts in `git rebase` and `git merge --squash` are refused for now.

A `<commit>` can be `HEAD~2`, `HEAD@{1}`, a branch, a tag or a commit id.

## Rescue Lessons

Pick one from the demo menu. Each lesson builds a broken repo, states a goal and gives hints. Lessons are data in `src/lib/lessons.ts`.

## Tech Stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- Framer Motion
- Biome

## Local Development

1. Install dependencies:

```bash
npm install
```

2. Start the development server:

```bash
npm run dev
```

3. Open the app in your browser:

```text
http://localhost:3000
```

## Available Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run format
npm test
```

`npm run build` does not touch the database. After a schema change, run `npm run db:push` yourself.

## Project Structure

- `src/app/page.tsx`: marketing homepage with a call-to-action into the tool.
- `src/app/git-visualizer/page.tsx`: main UI, demos, settings, and command execution flow.
- `src/components/GitGraphComponent.tsx`: SVG graph renderer.
- `src/components/TerminalComponent.tsx`: terminal UI and command history.
- `src/lib/gitParser/*`: command parsing and validation.
- `src/lib/gitExecutor/*`: git operation simulation and state transitions.
- `src/lib/gitState.ts`: repository state model and graph construction helpers.
- `src/lib/demoCommands.ts`: built-in demo command sequences.

## Notes

- This project simulates Git behavior for learning and visualization. It is not a full Git implementation.
- Some commands intentionally support a focused subset of real Git syntax.
- Settings are stored in local storage so presentation preferences persist between sessions.
