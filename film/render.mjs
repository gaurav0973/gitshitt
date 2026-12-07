// Draws the film in headless Chrome and encodes it with ffmpeg.
//   node film/render.mjs stills 1,4.6,11 <folder>   frames for checking
//   node film/render.mjs film <sound.wav> <out.mp4>
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cues = JSON.parse(readFileSync(join(here, "cues.json"), "utf8"));
const CHROME =
  process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const font = (name, file) => {
  const data = readFileSync(
    join(here, "../node_modules/@fontsource-variable", name, "files", file),
  ).toString("base64");
  const family = name === "manrope" ? "Manrope" : "GeistMono";
  return `@font-face{font-family:${family};font-weight:200 800;src:url(data:font/woff2;base64,${data})}`;
};

const work = mkdtempSync(join(tmpdir(), "film-"));
const page = join(work, "film.html");
writeFileSync(
  page,
  `<!doctype html><meta charset="utf-8"><style>
${font("manrope", "manrope-latin-wght-normal.woff2")}
${font("geist-mono", "geist-mono-latin-wght-normal.woff2")}
</style><canvas id="c" width="1920" height="1080"></canvas>
<script>const C=${JSON.stringify(cues)};</script>
<script>${readFileSync(join(here, "film.js"), "utf8")}</script>`,
);

const chrome = spawn(CHROME, [
  "--headless=new",
  "--remote-debugging-port=0",
  `--user-data-dir=${join(work, "profile")}`,
  "--no-first-run",
  pathToFileURL(page).href,
]);

const port = await new Promise((resolve, reject) => {
  let log = "";
  chrome.stderr.on("data", (d) => {
    log += d;
    const match = log.match(/ws:\/\/127\.0\.0\.1:(\d+)\//);
    if (match) resolve(match[1]);
  });
  chrome.on("exit", () => reject(new Error(`Chrome exited: ${log}`)));
});

let target;
while (!target) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  target = list.find((x) => x.type === "page" && x.url.endsWith("film.html"));
  if (!target) await new Promise((r) => setTimeout(r, 100));
}
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener("open", r));

let nextId = 0;
const waiting = new Map();
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  waiting.get(message.id)?.(message);
  waiting.delete(message.id);
});
async function evaluate(expression) {
  const id = ++nextId;
  const reply = new Promise((r) => waiting.set(id, r));
  socket.send(
    JSON.stringify({
      id,
      method: "Runtime.evaluate",
      params: { expression, returnByValue: true, awaitPromise: true },
    }),
  );
  const { result } = await reply;
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception.description);
  }
  return result.result.value;
}

await evaluate(
  `new Promise(r => document.readyState === "complete" ? r() : addEventListener("load", r))
    .then(() => Promise.all([document.fonts.load("600 40px Manrope"), document.fonts.load("400 40px GeistMono")]))
    .then(() => true)`,
);

const frame = async (t) => {
  const url = await evaluate(
    `window.draw(${t}), document.getElementById("c").toDataURL("image/png")`,
  );
  return Buffer.from(url.split(",")[1], "base64");
};

const [mode, first, second] = process.argv.slice(2);
if (mode === "stills") {
  for (const t of first.split(",").map(Number)) {
    writeFileSync(join(second, `t${t.toFixed(2)}.png`), await frame(t));
  }
} else {
  const ffmpeg = spawn(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      String(cues.fps),
      "-i",
      "-",
      "-i",
      first,
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "22",
      "-vf",
      "scale=out_color_matrix=bt709,format=yuv420p",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      "-shortest",
      second,
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  for (let n = 0; n < cues.duration * cues.fps; n++) {
    const png = await frame(n / cues.fps);
    if (!ffmpeg.stdin.write(png)) {
      await new Promise((r) => ffmpeg.stdin.once("drain", r));
    }
  }
  ffmpeg.stdin.end();
  const code = await new Promise((r) => ffmpeg.on("exit", r));
  if (code !== 0) throw new Error(`ffmpeg failed: ${code}`);
}

socket.close();
chrome.kill();
