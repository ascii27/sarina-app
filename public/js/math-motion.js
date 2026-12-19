// Motion for Math Meadow: it shows where each number comes from, so a row of "=" is not a puzzle.
//
//   chain(show)               the "equation path" on top of a lesson step (show in data/math.json):
//                             the line it came from, arrows down to the new line, and a label on
//                             each arrow ("6 is 2 and 4"). playChain() draws it step by step.
//   animatePicture(root, ms)  a picture's moving parts (math-pictures.js): dots that move fly from
//                             the spot they left, new things pop in, taken-away things float off.
//   flyNumbers(screen, list)  in "try it": a number she found flies down from its box into the
//                             next step.
//
// A show is { from?, to, moves? }. `from` and `to` are rows of tokens: a number with an optional
// color letter ("8p" purple, "6k" pink, "10y" a new number on --highlight), an operator, "?" (a
// dashed box) or "|" (a gap between two parts of a row). A move is { from: [i], to: [j], say? }:
// indexes into the rows. One "from" and two "to" is a split (6 → 2 and 4), two "from" and one "to"
// is a join (8 and 2 → 10), and the same number of each pairs them up in order. A move without
// `say` is a thin arrow: the number just comes down.
import { h } from "./ui.js";

export const calm = () => !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const POP = [{ transform: "scale(0)", opacity: 0 }, { transform: "scale(1.15)", opacity: 1, offset: 0.7 }, { transform: "scale(1)", opacity: 1 }];

// "8p" → { t: "8", c: "p" }; "+" → { t: "+", op: true }
export function token(s) {
  const m = /^(\d+)([pky])?$/.exec(s);
  if (m) return { t: m[1], c: m[2] || "" };
  if (s === "?") return { t: "?", ask: true };
  if (s === "|") return { t: "", gap: true };
  return { t: s, op: true };
}
export const rowText = row => row.map(token).filter(t => !t.gap).map(t => t.t).join(" ");

const tokEl = (s, i) => {
  const t = token(s);
  return h("span", { class: `tok ${t.c ? `nc ${t.c}` : ""} ${t.op ? "op" : ""} ${t.ask ? "ask-tok" : ""} ${t.gap ? "gap" : ""}`, "data-i": i }, t.t);
};

export function chain(show) {
  if (!show?.to) return null;
  const chars = rowText(show.to).length;
  const size = Math.min(68, Math.floor(1000 / Math.max(6, chars)));
  const fromChars = show.from ? rowText(show.from).length : 0;
  const fromSize = Math.min(44, Math.floor(980 / Math.max(6, fromChars)));
  const el = h("div", { class: `chain ${show.from ? "two" : "one"}`, role: "img",
    "aria-label": show.from ? `${rowText(show.from)}, then ${rowText(show.to)}` : rowText(show.to) },
    show.from ? h("div", { class: "chain-row from", style: `font-size:${fromSize}px` }, show.from.map(tokEl)) : null,
    show.from ? h("div", { class: "chain-gap" }) : null,
    h("div", { class: "chain-row to", style: `font-size:${size}px` }, show.to.map(tokEl)));
  el._show = show;
  return el;
}

// Where a box is inside `box`, in its own (unscaled) pixels.
function place(el, box, ratio) {
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  return { x: (r.left - b.left) / ratio, y: (r.top - b.top) / ratio, w: r.width / ratio, h: r.height / ratio };
}

const ARROW_MS = 600, MOVE_GAP = 950;

// Draws the arrows and labels, then plays them: each move's arrow grows, its label appears and the
// new numbers pop in at the arrow's end; the rest of the row follows. Thin arrows (numbers that
// just come down) all go first. Returns { end, firstSay }: when it ends, and when the first
// labeled arrow lands (the picture moves then).
export function playChain(el, start = 0) {
  const show = el?._show;
  if (!show) return { end: start, firstSay: start };
  el.querySelectorAll(".chain-arrows, .chain-label").forEach(n => n.remove());
  const to = [...el.querySelectorAll(".chain-row.to .tok")];
  const from = [...el.querySelectorAll(".chain-row.from .tok")];
  const moves = (show.moves || []).filter(m => m.from.every(i => from[i]) && m.to.every(i => to[i]));
  const ratio = el.getBoundingClientRect().width / el.offsetWidth || 1;
  const W = el.offsetWidth, H = el.offsetHeight;
  const NS = "http://www.w3.org/2000/svg";
  const arrows = document.createElementNS(NS, "svg");
  arrows.setAttribute("class", "chain-arrows");
  arrows.setAttribute("viewBox", `0 0 ${W} ${H}`);
  arrows.setAttribute("width", W);
  arrows.setAttribute("height", H);
  arrows.setAttribute("aria-hidden", "true");
  el.append(arrows);

  const still = calm();
  const when = new Map(); // token index in `to` → when it pops in
  const labels = [];
  const plain = moves.some(m => !m.say) ? 500 : 0;
  let k = 0;
  const startOf = m => m.say ? start + plain + MOVE_GAP * k++ : start;
  moves.forEach(m => {
    const t0 = startOf(m);
    const pairs = m.from.length === m.to.length ? m.from.map((f, i) => [f, m.to[i]])
      : m.from.flatMap(f => m.to.map(t => [f, t]));
    const mids = [];
    for (const [f, t] of pairs) {
      const a = place(from[f], el, ratio), b = place(to[t], el, ratio);
      const x1 = a.x + a.w / 2, y1 = a.y + a.h + 2, x2 = b.x + b.w / 2, y2 = b.y - 4;
      const my = (y1 + y2) / 2;
      mids.push({ x: (x1 + x2) / 2, y: my });
      const color = token(show.to[t]).c;
      const cls = `arrow ${m.say ? color : "plain"}`;
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`);
      path.setAttribute("class", cls);
      const head = document.createElementNS(NS, "path");
      head.setAttribute("d", `M${x2 - 9} ${y2 - 11} L${x2} ${y2} L${x2 + 9} ${y2 - 11}`);
      head.setAttribute("class", `${cls} head`);
      arrows.append(path, head);
      if (!still) {
        const len = path.getTotalLength?.() || 200;
        path.style.strokeDasharray = `${len}`;
        path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: ARROW_MS, delay: t0, easing: "ease-in-out", fill: "both" });
        head.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay: t0 + ARROW_MS - 100, fill: "both" });
      }
      when.set(t, Math.max(when.get(t) ?? 0, t0 + ARROW_MS - 80));
    }
    if (m.say) labels.push({ say: m.say, x: mids.reduce((s, p) => s + p.x, 0) / mids.length, y: mids[0].y, t0 });
  });

  // Labels sit on their arrows, nudged right so they never cover each other.
  let right = -Infinity;
  labels.sort((a, b) => a.x - b.x).forEach(l => {
    const pill = h("span", { class: "chain-label" }, l.say);
    el.append(pill);
    const w = pill.offsetWidth, ht = pill.offsetHeight;
    const left = Math.min(W - w, Math.max(0, l.x - w / 2, right + 10));
    right = left + w;
    pill.style.left = `${left}px`;
    pill.style.top = `${l.y - ht / 2}px`;
    if (!still) pill.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1)" }], { duration: 300, delay: l.t0 + 250, fill: "both" });
  });

  // The new row: numbers at the end of an arrow pop in when it arrives; the rest follow in order.
  let t = start + (moves.length ? 0 : 150), end = t;
  to.forEach((tok, i) => {
    const s = show.to[i];
    if (when.has(i)) t = Math.max(t, when.get(i));
    else if (!token(s).op) t += 380;
    const at = when.get(i) ?? t;
    end = Math.max(end, at + 450);
    if (!still) tok.animate(POP, { duration: 450, delay: at, easing: "ease-out", fill: "backwards" });
  });
  el.classList.remove("pending");
  const said = labels.length ? Math.min(...labels.map(l => l.t0)) : start;
  return { end, firstSay: said + ARROW_MS };
}

// How far an element really moves on screen for 1px of its own: the frame is scaled to fit the
// iPad, and step pictures are zoomed to fit their box.
function pxRatio(el) {
  const before = el.getBoundingClientRect().left;
  el.style.transform = "translateX(100px)";
  const after = el.getBoundingClientRect().left;
  el.style.transform = "";
  return (after - before) / 100 || 1;
}
const mid = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

// Plays a picture's moving parts. Things marked data-arrive pair up, in order, with spots marked
// data-leave: a dot flies from the spot it left. An arrival with no spot pops in; a spot with no
// arrival lets its thing (.poof) float away.
export function animatePicture(root, start = 0) {
  if (!root) return 0;
  const pic = root.matches?.(".picture") ? root : root.querySelector(".picture");
  pic?.classList.remove("pending");
  if (!pic || calm()) return start;
  const arrive = [...pic.querySelectorAll("[data-arrive]")], leave = [...pic.querySelectorAll("[data-leave]")];
  let end = start;
  arrive.forEach((el, i) => {
    const delay = start + i * 200, src = leave[i];
    if (src) {
      const a = mid(el), b = mid(src), r = pxRatio(el);
      el.animate([
        { transform: `translate(${(b.x - a.x) / r}px, ${(b.y - a.y) / r}px)` },
        { transform: `translate(${(b.x - a.x) / r / 2}px, ${(b.y - a.y) / r / 2 - 40}px)`, offset: 0.5 },
        { transform: "translate(0, 0)" },
      ], { duration: 800, delay, easing: "ease-in-out", fill: "backwards" });
      end = Math.max(end, delay + 800);
    } else {
      el.animate(POP, { duration: 450, delay, easing: "ease-out", fill: "backwards" });
      end = Math.max(end, delay + 450);
    }
  });
  leave.slice(arrive.length).forEach((el, i) => {
    const poof = el.querySelector(".poof");
    const delay = start + 300 + i * 160;
    poof?.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 1, transform: "translateY(-6px)", offset: 0.3 }, { opacity: 0, transform: "translateY(-40px)" }],
      { duration: 900, delay, easing: "ease-in", fill: "both" });
    end = Math.max(end, delay + 900);
  });
  return end;
}

// In "try it": each { from, to } element pair is a number she found (in a box on an earlier step)
// and the spot where it is used now. A copy flies down; the spot shows it when it lands.
export function flyNumbers(screen, list, start = 120) {
  if (!screen || !list.length || calm()) return;
  const ratio = screen.getBoundingClientRect().width / screen.offsetWidth || 1;
  const s = screen.getBoundingClientRect();
  list.forEach(({ from, to }, i) => {
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const delay = start + i * 300;
    const fly = h("span", { class: `fly-num ${to.className.replace(/\b(tok|var)\b/g, "")}`, "aria-hidden": "true" }, to.textContent);
    fly.style.left = `${(b.left - s.left) / ratio}px`;
    fly.style.top = `${(b.top - s.top) / ratio}px`;
    screen.append(fly);
    const dx = (a.left + a.width / 2 - (b.left + b.width / 2)) / ratio, dy = (a.top + a.height / 2 - (b.top + b.height / 2)) / ratio;
    fly.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 0 },
      { transform: `translate(${dx}px, ${dy}px) scale(1.15)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${dx * 0.4 + 90}px, ${dy * 0.5}px) scale(1.1)`, opacity: 1, offset: 0.55 },
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
    ], { duration: 900, delay, easing: "ease-in-out", fill: "both" }).finished.then(() => fly.remove(), () => fly.remove());
    to.animate([{ opacity: 0 }, { opacity: 0, offset: 0.99 }, { opacity: 1 }], { duration: 900, delay, fill: "backwards" });
    from.animate([{ transform: "scale(1)" }, { transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 400, delay });
  });
}
