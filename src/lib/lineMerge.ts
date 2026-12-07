/**
 * Line-level three-way merge, like git: changes to different parts of a file
 * combine, and only overlapping (or touching) changes conflict.
 */
const toLines = (content: string | undefined) =>
  content === undefined || content === "" ? [] : content.split("\n");

const same = (a: string[], b: string[]) =>
  a.length === b.length && a.every((line, i) => line === b[i]);

/** Longest common subsequence: base line number -> line number in other. */
function matchLines(base: string[], other: string[]): Map<number, number> {
  const length = Array.from({ length: base.length + 1 }, () =>
    new Array<number>(other.length + 1).fill(0),
  );
  for (let i = base.length - 1; i >= 0; i--) {
    for (let j = other.length - 1; j >= 0; j--) {
      length[i][j] =
        base[i] === other[j]
          ? length[i + 1][j + 1] + 1
          : Math.max(length[i + 1][j], length[i][j + 1]);
    }
  }

  const matches = new Map<number, number>();
  let i = 0;
  let j = 0;
  while (i < base.length && j < other.length) {
    if (base[i] === other[j]) matches.set(i++, j++);
    else if (length[i + 1][j] >= length[i][j + 1]) i++;
    else j++;
  }
  return matches;
}

/** One conflict block. Lines both sides share at the edges stay outside. */
function conflictBlock(a: string[], b: string[], label: string): string[] {
  const shortest = Math.min(a.length, b.length);

  let start = 0;
  while (start < shortest && a[start] === b[start]) start++;

  let end = 0;
  while (
    end < shortest - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end++;
  }

  return [
    ...a.slice(0, start),
    "<<<<<<< HEAD",
    ...a.slice(start, a.length - end),
    "=======",
    ...b.slice(start, b.length - end),
    `>>>>>>> ${label}`,
    ...a.slice(a.length - end),
  ];
}

/** Both versions of a whole file with git-style markers. */
export function withConflictMarkers(
  ours: string | undefined,
  theirs: string | undefined,
  label: string,
): string {
  return conflictBlock(toLines(ours), toLines(theirs), label).join("\n");
}

export function mergeText(
  baseText: string | undefined,
  oursText: string,
  theirsText: string,
  label: string,
): { text: string; conflict: boolean } {
  const base = toLines(baseText);
  const ours = toLines(oursText);
  const theirs = toLines(theirsText);
  const inOurs = matchLines(base, ours);
  const inTheirs = matchLines(base, theirs);

  const out: string[] = [];
  let conflict = false;
  let b = 0;
  let o = 0;
  let t = 0;

  // Walk from one line that all three share to the next
  for (let i = 0; i <= base.length; i++) {
    const atEnd = i === base.length;
    const oursAt = atEnd ? ours.length : inOurs.get(i);
    const theirsAt = atEnd ? theirs.length : inTheirs.get(i);
    if (oursAt === undefined || theirsAt === undefined) continue;

    const was = base.slice(b, i);
    const mine = ours.slice(o, oursAt);
    const other = theirs.slice(t, theirsAt);
    if (same(mine, was)) out.push(...other);
    else if (same(other, was) || same(mine, other)) out.push(...mine);
    else {
      out.push(...conflictBlock(mine, other, label));
      conflict = true;
    }

    if (!atEnd) out.push(base[i]);
    b = i + 1;
    o = oursAt + 1;
    t = theirsAt + 1;
  }

  return { text: out.join("\n"), conflict };
}

/** Resolve every conflict block in a marked file the same way. */
export function resolveMarkers(
  content: string,
  side: "ours" | "theirs" | "both",
): string {
  const out: string[] = [];
  let part: "outside" | "ours" | "theirs" = "outside";

  for (const line of content.split("\n")) {
    if (part === "outside" && line.startsWith("<<<<<<< ")) part = "ours";
    else if (part === "ours" && line === "=======") part = "theirs";
    else if (part === "theirs" && line.startsWith(">>>>>>> ")) part = "outside";
    else if (part === "outside" || side === "both" || side === part) {
      out.push(line);
    }
  }

  return out.join("\n");
}
