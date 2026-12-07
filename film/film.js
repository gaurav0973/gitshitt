// "Reset" : three commits fall out of history and are brought home.
// draw(t) is a pure function of time, so any frame can be rendered alone.
/* global C, document, window */

const W = 1920;
const H = 1080;
const canvas = document.getElementById("c");
const g = canvas.getContext("2d");

const INK = "#0a0a0a";
const CREAM = "#ffedd5";
const WHITE = "#fafafa";
const GREY = "#8a8a8a";
const PURPLE = "#c084fc";
const GREEN = "#4ade80";
const ORANGE = "#ff8a1f";

const RAIL = 430;
const FLOOR = 1560;
const DEPTH = 960; // how far the camera drops
const GROUND = FLOOR + 92;
const XS = [380, 670, 960, 1250, 1540];
const NAMES = ["init", "add readme", "add login", "fix header", "ship it"];
const HASHES = ["1C0A7B2E", "5F21D9A4", "A83E10C7", "9B4C6F21", "E7D25A90"];
const REST_X = [760, 1030, 1310];
const REST_TILT = [-0.22, 0.12, 0.3];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, p) => a + (b - a) * p;
const ease = (p) => p * p * (3 - 2 * p);
const easeOut = (p) => 1 - (1 - p) ** 3;
const back = (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
const rand = (n) => {
  const s = Math.sin(n * 91.73) * 43758.5453;
  return s - Math.floor(s);
};

function camera(t) {
  // follow the fall down, rise again with the rescue
  const down = ease(seg(t, C.enter1 + 0.35, C.land[0] + 0.15));
  const up = ease(seg(t, C.grab + 0.35, C.home[0]));
  return (down - up) * DEPTH;
}

/** Where commit i is at time t, and how it is feeling. */
function actor(i, t) {
  const a = {
    x: XS[i],
    y: RAIL,
    r: 58,
    tilt: 0,
    sx: 1,
    sy: 1,
    mood: "calm",
    look: [0, 0],
    dim: 0,
    show: 1,
  };

  const born = seg(t, C.appear[i], C.appear[i] + 0.55);
  a.show = born > 0 ? 1 : 0;
  a.y = RAIL - (1 - easeOut(born)) * 260;
  const squash = Math.sin(
    seg(t, C.appear[i] + 0.4, C.appear[i] + 0.8) * Math.PI,
  );
  a.sx = 1 + 0.18 * squash;
  a.sy = 1 - 0.18 * squash;
  a.y += Math.sin(t * 2.4 + i * 1.7) * 4 * born;

  // they watch the command being typed
  if (t > C.type1[0] && t < C.enter1) {
    a.look = [(960 - a.x) / 900, 1];
    if (i >= 2 && t > C.type1[1] - 0.35) {
      a.mood = "scared";
      a.x += Math.sin(t * 55 + i) * 3;
    }
  }

  const k = i - 2;
  if (k >= 0 && t >= C.enter1) {
    // the fall: a short hang, then gravity, then a bounce
    const start = C.enter1 + 0.12 + k * 0.1;
    const p = seg(t, start, C.land[k]);
    a.x = lerp(XS[i], REST_X[k], p);
    a.y = lerp(RAIL, FLOOR, p * p);
    // a wobble, not a spin, so the frightened face stays readable
    a.tilt = Math.sin(p * Math.PI * 3 + k) * 0.3;
    a.mood = "scared";
    a.look = [0, -1];
    const thud = Math.sin(seg(t, C.land[k], C.land[k] + 0.4) * Math.PI);
    a.sx = 1 + 0.32 * thud;
    a.sy = 1 - 0.32 * thud;
    a.y += 18 * thud;
    if (p === 1) {
      a.tilt = REST_TILT[k];
      a.mood = "lost";
      a.look = [Math.sin(t * 1.3 + k * 2), -0.3];
      a.dim = ease(seg(t, C.land[k], C.land[k] + 0.9));
    }

    // the light finds them, newest first
    const f = C.found[2 - k];
    if (t >= f) {
      const wake = seg(t, f, f + 0.45);
      a.dim = 1 - ease(wake);
      a.mood = "hope";
      a.look = [-0.4, -1];
      a.tilt = lerp(REST_TILT[k], 0, back(wake));
      a.y = FLOOR - Math.sin(wake * Math.PI) * 55;
    }

    // hauled home as one chain
    if (t >= C.grab + 0.25) {
      const q = ease(seg(t, C.grab + 0.25 + k * 0.12, C.home[k]));
      a.x = lerp(REST_X[k], XS[i], q);
      a.y = lerp(FLOOR, RAIL, q) - Math.sin(q * Math.PI) * 60;
      a.tilt = Math.sin(q * Math.PI * 2) * 0.35;
      a.mood = q > 0.97 ? "joy" : "hope";
      a.look = [0, -1];
      const snap = Math.sin(seg(t, C.home[k], C.home[k] + 0.4) * Math.PI);
      a.sx = 1 + 0.24 * snap;
      a.sy = 1 - 0.24 * snap;
      a.dim = 0;
    }
  } else if (k < 0 && t >= C.enter1) {
    // the two left behind look down after their friends
    a.look = [0.5, 1];
    a.mood = "worried";
    if (t > C.home[0]) a.mood = "joy";
  }
  return a;
}

function eye(x, y, a, t, seed) {
  const blink = (t * 0.9 + seed) % 3.1 < 0.12 && a.mood !== "scared";
  g.lineCap = "round";
  if (a.mood === "joy") {
    g.strokeStyle = WHITE;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(x, y + 6, 11, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
    return;
  }
  const open = blink ? 0.1 : a.mood === "lost" ? 0.6 : 1;
  const size = a.mood === "scared" ? 14 : 13;
  g.fillStyle = WHITE;
  g.beginPath();
  g.ellipse(x, y, size, size * 1.15 * open, 0, 0, Math.PI * 2);
  g.fill();
  if (open > 0.3) {
    g.fillStyle = INK;
    g.beginPath();
    g.arc(
      x + clamp(a.look[0], -1, 1) * 5,
      y + clamp(a.look[1], -1, 1) * 5 * open,
      a.mood === "scared" ? 5 : 7,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
}

function creature(i, t) {
  const a = actor(i, t);
  if (!a.show) return;
  const colour = i >= 2 ? PURPLE : CREAM;
  g.save();
  g.translate(a.x, a.y);
  g.rotate(a.tilt);
  g.scale(a.sx, a.sy);
  g.globalAlpha = 1 - a.dim * 0.55;
  g.shadowColor = colour;
  g.shadowBlur = 34 * (1 - a.dim);
  g.fillStyle = "#141114";
  g.strokeStyle = colour;
  g.lineWidth = 9;
  g.beginPath();
  g.arc(0, 0, a.r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.shadowBlur = 0;
  g.globalAlpha = 1;
  eye(-20, -12, a, t, i * 0.7);
  eye(20, -12, a, t, i * 0.7);
  // mouth
  g.strokeStyle = WHITE;
  g.lineWidth = 5;
  g.beginPath();
  if (a.mood === "scared") {
    g.ellipse(0, 27, 12, 8, 0, 0, Math.PI * 2);
  } else if (a.mood === "lost" || a.mood === "worried") {
    g.arc(0, 34, 13, Math.PI * 1.2, Math.PI * 1.8);
  } else {
    g.arc(0, 14, a.mood === "joy" ? 18 : 13, Math.PI * 0.2, Math.PI * 0.8);
  }
  g.stroke();
  g.restore();

  // name and hash stay upright under the commit
  const settled = seg(t, C.appear[i] + 0.4, C.appear[i] + 0.8);
  const falling = i >= 2 && t > C.enter1 && t < C.found[4 - i];
  g.globalAlpha = settled * (falling ? 0.28 : 1);
  g.textAlign = "center";
  g.fillStyle = WHITE;
  g.font = "600 34px Manrope";
  g.fillText(NAMES[i], a.x, a.y + 118);
  g.fillStyle = GREY;
  g.font = "400 24px GeistMono";
  g.fillText(HASHES[i], a.x, a.y + 154);
  g.globalAlpha = 1;
}

function rail(t) {
  const draw = (x1, x2, colour, alpha = 1) => {
    g.globalAlpha = alpha;
    g.strokeStyle = colour;
    g.lineWidth = 10;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x1, RAIL);
    g.lineTo(x2, RAIL);
    g.stroke();
    g.globalAlpha = 1;
  };
  for (let i = 0; i < 4; i++) {
    const grown = easeOut(seg(t, C.appear[i + 1], C.appear[i + 1] + 0.45));
    if (grown === 0) continue;
    const kept = i < 1;
    if (kept || t < C.enter1) {
      draw(XS[i], lerp(XS[i], XS[i + 1], grown), "#4a403a");
    } else if (t >= C.home[Math.max(0, i - 1)]) {
      draw(XS[i], XS[i + 1], "#4a403a");
    }
  }
  // the broken end crumbles
  if (t >= C.enter1 && t < C.enter1 + 1.2) {
    const p = t - C.enter1;
    for (let n = 0; n < 26; n++) {
      g.globalAlpha = clamp(1 - p);
      g.fillStyle = n % 3 ? "#7a6a60" : CREAM;
      g.fillRect(
        lerp(XS[1] + 70, XS[4], rand(n)) + (rand(n + 9) - 0.5) * 200 * p,
        RAIL + (rand(n + 3) - 0.7) * 260 * p + 900 * p * p,
        6 + rand(n + 5) * 9,
        6 + rand(n + 7) * 9,
      );
    }
    g.globalAlpha = 1;
  }
}

/** The HEAD marker jumps back three on reset and forward again on rescue. */
function head(t) {
  if (t < C.appear[0] + 0.5) return;
  let x = XS[0];
  for (let i = 1; i < 5; i++) {
    x = lerp(x, XS[i], ease(seg(t, C.appear[i] + 0.1, C.appear[i] + 0.5)));
  }
  const away = easeOut(seg(t, C.enter1, C.enter1 + 0.28));
  const home = ease(seg(t, C.home[2], C.home[2] + 0.3));
  x = lerp(x, XS[1], away);
  x = lerp(x, XS[4], home);
  const hop = Math.sin(away * Math.PI) * 90 + Math.sin(home * Math.PI) * 90;
  const y = RAIL - 128 - hop + Math.sin(t * 3) * 4;
  g.fillStyle = WHITE;
  g.beginPath();
  g.roundRect(x - 68, y - 30, 136, 52, 12);
  g.fill();
  g.beginPath();
  g.moveTo(x - 12, y + 21);
  g.lineTo(x, y + 38);
  g.lineTo(x + 12, y + 21);
  g.fill();
  g.fillStyle = INK;
  g.font = "600 28px GeistMono";
  g.textAlign = "center";
  g.fillText("HEAD", x, y + 6);
}

/** git reflog is a searchlight from HEAD down into the dark. */
function searchlight(t) {
  const on = seg(t, C.enter2, C.enter2 + 0.3);
  const off = seg(t, C.found[2] + 0.5, C.found[2] + 1.0);
  const power = on * (1 - off);
  if (power <= 0) return;
  // sweeps left to right, arriving on each commit at its found time
  const keys = [
    [C.enter2, 1760],
    [C.found[0], REST_X[2]],
    [C.found[1], REST_X[1]],
    [C.found[2], REST_X[0]],
  ];
  let target = keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    target = lerp(target, keys[i][1], ease(seg(t, keys[i - 1][0], keys[i][0])));
  }
  const grad = g.createLinearGradient(XS[1], RAIL, target, FLOOR);
  grad.addColorStop(0, "rgba(255,237,213,0.02)");
  grad.addColorStop(1, "rgba(255,237,213,0.3)");
  g.globalAlpha = power;
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(XS[1] - 10, RAIL + 175);
  g.lineTo(XS[1] + 10, RAIL + 175);
  g.lineTo(target + 150, FLOOR + 90);
  g.lineTo(target - 150, FLOOR + 90);
  g.fill();
  g.fillStyle = "rgba(255,237,213,0.16)";
  g.beginPath();
  g.ellipse(target, FLOOR + 90, 150, 26, 0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
}

function lifeline(t) {
  if (t < C.grab || t > C.home[2] + 0.5) return;
  const reach = easeOut(seg(t, C.grab, C.grab + 0.28));
  const fade = 1 - seg(t, C.home[2], C.home[2] + 0.5);
  // the thread rejoins the branch in order: login, fix header, ship it
  const points = [2, 3, 4].map((i) => actor(i, t));
  const from = { x: XS[1], y: RAIL };
  g.globalAlpha = fade;
  g.strokeStyle = CREAM;
  g.shadowColor = CREAM;
  g.shadowBlur = 30;
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(from.x, from.y);
  g.lineTo(lerp(from.x, points[0].x, reach), lerp(from.y, points[0].y, reach));
  if (reach === 1) {
    g.lineTo(points[1].x, points[1].y);
    g.lineTo(points[2].x, points[2].y);
  }
  g.stroke();
  g.shadowBlur = 0;
  g.globalAlpha = 1;
}

function sparks(t) {
  [4, 3, 2].forEach((i) => {
    const p = (t - C.home[i - 2]) / 0.7;
    if (p < 0 || p > 1) return;
    for (let n = 0; n < 14; n++) {
      const angle = (n / 14) * Math.PI * 2 + i;
      const d = 70 + easeOut(p) * (60 + rand(n * i) * 60);
      g.globalAlpha = 1 - p;
      g.fillStyle = n % 2 ? CREAM : GREEN;
      g.beginPath();
      g.arc(
        XS[i] + Math.cos(angle) * d,
        RAIL + Math.sin(angle) * d,
        6,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    g.globalAlpha = 1;
  });
}

function terminal(t) {
  const blocks = [
    {
      cmd: "git reset --hard HEAD~3",
      type: C.type1,
      enter: C.enter1,
      from: 1.9,
      to: 6.0,
      out: [],
    },
    {
      cmd: "git reflog",
      type: C.type2,
      enter: C.enter2,
      from: 7.7,
      to: 12.2,
      out: [
        `${HASHES[1]} HEAD@{0}: reset --hard HEAD~3`,
        `${HASHES[4]} HEAD@{1}: commit: ship it`,
      ],
    },
    {
      cmd: "git reset --hard HEAD@{1}",
      type: C.type3,
      enter: C.enter3,
      from: 12.2,
      to: C.grab + 0.9,
      out: [],
    },
  ];
  for (const b of blocks) {
    const alpha =
      seg(t, b.from, b.from + 0.25) * (1 - seg(t, b.to - 0.25, b.to));
    if (alpha <= 0) continue;
    const typed = b.cmd.slice(
      0,
      Math.round(seg(t, b.type[0], b.type[1]) * b.cmd.length),
    );
    const open =
      b.out.length && t > b.enter ? easeOut(seg(t, b.enter, b.enter + 0.3)) : 0;
    const height = 124 + open * 112;
    const y = H - 70 - height;
    g.globalAlpha = alpha;
    g.fillStyle = "rgba(6,6,6,0.94)";
    g.strokeStyle = "rgba(255,247,237,0.22)";
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(400, y, 1120, height, 22);
    g.fill();
    g.stroke();
    g.textAlign = "left";
    g.font = "500 50px GeistMono";
    g.fillStyle = GREEN;
    g.fillText("$", 450, y + 78);
    g.fillStyle = WHITE;
    g.fillText(typed, 510, y + 78);
    const caret = 510 + g.measureText(typed).width + 6;
    if (t < b.enter && (t * 2.4) % 1 < 0.6) g.fillRect(caret, y + 36, 24, 52);
    // a flash when Enter lands
    const hit = t >= b.enter ? 1 - seg(t, b.enter, b.enter + 0.35) : 0;
    if (hit > 0) {
      g.fillStyle = `rgba(255,237,213,${0.3 * hit})`;
      g.beginPath();
      g.roundRect(400, y, 1120, height, 22);
      g.fill();
    }
    if (open > 0) {
      g.globalAlpha = alpha * open;
      g.font = "400 32px GeistMono";
      b.out.forEach((line, n) => {
        g.fillStyle = n === 1 ? CREAM : GREY;
        g.fillText(line, 450, y + 140 + n * 52);
      });
    }
    g.globalAlpha = 1;
  }
}

function world(t) {
  const cam = camera(t);
  const shake = [C.enter1, ...C.land, ...C.home].reduce(
    (sum, at) => sum + (t > at ? Math.exp(-(t - at) * 11) : 0),
    0,
  );
  g.save();
  g.translate(
    Math.sin(t * 91) * 9 * shake,
    -cam + Math.cos(t * 77) * 9 * shake,
  );
  // dust gives the fall something to move past
  for (let n = 0; n < 150; n++) {
    g.fillStyle = `rgba(255,237,213,${0.05 + rand(n + 2) * 0.16})`;
    g.beginPath();
    g.arc(
      rand(n) * W,
      rand(n + 1) * 2300 - 100 + Math.sin(t + n) * 5,
      1 + rand(n + 4) * 2.4,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  // the floor of the dark
  g.strokeStyle = "rgba(255,247,237,0.09)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(260, GROUND);
  g.lineTo(1660, GROUND);
  g.stroke();

  searchlight(t);
  rail(t);
  lifeline(t);
  for (let i = 0; i < 5; i++) creature(i, t);
  head(t);
  sparks(t);
  g.restore();
}

function card(t) {
  const p = seg(t, C.card, C.card + 0.6);
  if (p <= 0) return;
  g.fillStyle = `rgba(10,10,10,${ease(p)})`;
  g.fillRect(0, 0, W, H);
  const rise = (delay) => {
    const q = easeOut(seg(t, C.card + delay, C.card + delay + 0.6));
    g.globalAlpha = q;
    return (1 - q) * 36;
  };
  g.textAlign = "center";
  let off = rise(0.2);
  g.fillStyle = WHITE;
  g.font = "650 132px Manrope";
  g.fillText("Break it.", W / 2, 420 + off);
  off = rise(0.55);
  g.fillStyle = CREAM;
  g.fillText("Get it back.", W / 2, 570 + off);

  off = rise(1.05);
  g.font = "500 62px Manrope";
  g.fillStyle = WHITE;
  const word = "gitshitt";
  const width = g.measureText(word).width;
  const left = W / 2 - (width + 70) / 2;
  g.textAlign = "left";
  g.fillText(word, left + 70, 760 + off);
  // branch mark
  g.strokeStyle = ORANGE;
  g.lineWidth = 6;
  g.lineCap = "round";
  const y = 760 + off - 22;
  g.beginPath();
  g.moveTo(left + 10, y - 26);
  g.lineTo(left + 10, y + 10);
  g.moveTo(left + 42, y - 16);
  g.quadraticCurveTo(left + 42, y + 20, left + 18, y + 22);
  g.stroke();
  for (const [x, cy] of [
    [10, 20],
    [42, -24],
  ]) {
    g.beginPath();
    g.arc(left + x, y + cy, 9, 0, Math.PI * 2);
    g.stroke();
  }

  off = rise(1.35);
  g.textAlign = "center";
  g.font = "400 36px Manrope";
  g.fillStyle = "#a3a3a3";
  g.fillText("Practice Git where nothing can break", W / 2, 850 + off);
  g.globalAlpha = 1;
}

window.draw = (t) => {
  g.fillStyle = INK;
  g.fillRect(0, 0, W, H);
  // the warm glow belongs to the world above; it is left behind in the fall
  const warm = 1 - camera(t) / DEPTH;
  const glow = g.createRadialGradient(W / 2, -200, 50, W / 2, -200, 1150);
  glow.addColorStop(0, `rgba(150,92,52,${0.32 * warm + 0.03})`);
  glow.addColorStop(1, "rgba(150,92,52,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  world(t);
  terminal(t);
  card(t);
};
