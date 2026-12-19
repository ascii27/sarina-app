// The pictures in a trick lesson, drawn from the `picture` of a lesson step in data/math.json.
// Same style as the characters: flat fills and a 3px ink outline. Colors follow design/README.md:
// purple for the first number, pink for the second, dashed for an empty or taken-away spot.
//   frames  ten-frames with dots        { frames: [{ cells: "PPPPPPPPGG", label }], ops }
//   blocks  base-ten blocks             { groups: [{ rods: "PPN", cubes: "PPG", label }], ops }
//   groups  equal groups of a number    { boxes: "PPPPPPPPPG", value: "23", label }
//   cards   big number cards            { cards: [{ t: "2" }, { t: "7", hl: true, note: "2 + 5" }] }
// Letters: P purple, K pink, G dashed (empty or taken away), "." nothing. Lowercase letters move
// (math-motion.js plays them): p and k arrive, flying from a g spot or popping in; g is a spot whose
// thing just left, flying to an arrival or floating away. ("PPPPPPPPkk" and "ggKKKK": 2 pink dots
// slide into the purple frame.)
// Step pictures (math-step-pictures.js) also use answer spots: a label, a card's `t` or the
// `caption` under the picture can hold { ask: "<box name>" }, drawn from `given` (what she typed).
// A rod letter N is a pink ten with its top cube dashed (9 pretending to be 10).
import { h } from "./ui.js";

const INK = "#35255A", GHOST = "#8B7BB8";
const FILL = { P: "#9B86E8", K: "#F08BB4", N: "#F08BB4" };
const SOFT = { P: "#C9BCF5", K: "#F8B6CF" };

function fromSvg(markup, cls, label) {
  const el = h("span", { class: cls, role: label ? "img" : null, "aria-label": label || null, "aria-hidden": label ? null : "true" });
  el.innerHTML = markup;
  return el;
}

// What she typed into a box, shown where the picture asks for it: "?" until then, green when right,
// pink when not quite.
let GIVEN = {};
function spot(name) {
  const g = GIVEN[name];
  return h("span", { class: `ask ${g ? (g.ok ? "right" : "missed") : "empty"}` }, g ? g.value : "?");
}
const text = t => Array.isArray(t) ? t.map(p => p && p.ask ? spot(p.ask) : String(p)) : t != null && t.ask ? spot(t.ask) : t;
const labelEl = label => label != null ? h("span", { class: "pic-label" }, text(label)) : null;

const op = o => h("span", { class: "pic-op", "aria-hidden": "true" }, o);
const withOps = (items, ops = []) => items.flatMap((it, i) => i ? [ops[i - 1] ? op(ops[i - 1]) : null, it] : [it]);
const count = (s, set) => [...(s || "")].filter(c => set.includes(c.toUpperCase())).length;
// Moving parts: an arrival, or a spot whose thing leaves (in the color of the rest of its row).
const MOVE = c => c === "p" || c === "k" ? { "data-arrive": "" } : c === "g" ? { "data-leave": "" } : {};
const mainColor = s => ([...(s || "")].find(c => "PKpk".includes(c)) || "K").toUpperCase();

// ---------- Ten-frames ----------

// `loose`: just the dots, no empty spots (the dots that don't fit in a step picture).
function frame({ cells, label, loose }, i) {
  const list = loose ? [...cells].slice(0, 10) : [...cells.padEnd(10, ".")].slice(0, 10);
  return h("div", { class: "pic-item" },
    h("div", { class: `ten-frame ${i ? "second" : ""} ${loose ? "loose" : ""}`, role: "img", "aria-label": `${count(cells, "PK")} dots`,
      style: loose ? `grid-template-columns:repeat(${Math.min(5, list.length)}, 56px)` : null },
      list.map(c => {
        const k = c.toUpperCase();
        return h("span", { class: `dot ${k === "P" ? "p" : k === "K" ? "k" : k === "G" ? "g" : "none"}`, ...MOVE(c) },
          c === "g" ? h("span", { class: `poof ${mainColor(cells).toLowerCase()}` }) : null);
      })),
    labelEl(label));
}

// ---------- Base-ten blocks: tens rods and ones cubes ----------

const U = 20;      // one cube
const GAP = 8;     // between rods and between cube columns
const LINE = 3;

// A moving rod or cube is wrapped in a <g> that math-motion.js moves (see MOVE above).
const moving = (c, inner, gone) => c === "g" ? `<g data-leave="">${inner}<g class="poof">${gone}</g></g>`
  : c === "p" || c === "k" ? `<g data-arrive="">${inner}</g>` : inner;

function rodSvg(c, x, color) {
  const kind = c.toUpperCase();
  if (kind === "G") {
    return moving(c, `<rect x="${x}" y="1.5" width="${U}" height="${U * 10}" rx="4" fill="none" stroke="${GHOST}" stroke-width="${LINE}" stroke-dasharray="6 5"/>`, rodSvg(color, x));
  }
  if (c !== kind) return moving(c, rodSvg(kind, x));
  const fill = FILL[kind];
  const top = kind === "N"
    ? `<rect x="${x}" y="1.5" width="${U}" height="${U}" rx="4" fill="none" stroke="${GHOST}" stroke-width="${LINE}" stroke-dasharray="5 4"/>`
    : "";
  const y0 = kind === "N" ? 1.5 + U : 1.5;
  const h10 = kind === "N" ? U * 9 : U * 10;
  let lines = "";
  for (let k = 1; k < h10 / U; k++) lines += `<path d="M${x} ${y0 + k * U}h${U}" stroke="${INK}" stroke-width="2"/>`;
  return `${top}<rect x="${x}" y="${y0}" width="${U}" height="${h10}" rx="4" fill="${fill}" stroke="${INK}" stroke-width="${LINE}"/>${lines}`;
}

function cubeSvg(c, x, y, color) {
  const kind = c.toUpperCase();
  const body = kind === "G" ? `<rect x="${x}" y="${y}" width="${U}" height="${U}" rx="4" fill="none" stroke="${GHOST}" stroke-width="${LINE}" stroke-dasharray="5 4"/>`
    : `<rect x="${x}" y="${y}" width="${U}" height="${U}" rx="4" fill="${FILL[kind]}" stroke="${INK}" stroke-width="${LINE}"/>`;
  return moving(c, body, c === "g" ? cubeSvg(color, x, y) : "");
}

// Cubes stack from the bottom in columns of 5, next to the rods.
function blocks({ rods = "", cubes = "", label }) {
  const r = [...rods], c = [...cubes];
  const cols = Math.ceil(c.length / 5);
  const rodsW = r.length ? r.length * (U + GAP) - GAP : 0;
  const cubesW = cols ? cols * (U + 4) - 4 : 0;
  const width = rodsW + (rodsW && cubesW ? GAP * 2 : 0) + cubesW + 3;
  // As tall as a ten rod, or just the cubes when there are no rods.
  const height = r.length ? U * 10 + 3 : Math.min(5, c.length) * (U + 4) - 4 + 3;
  let body = r.map((k, i) => rodSvg(k, 1.5 + i * (U + GAP), mainColor(rods))).join("");
  const cx = 1.5 + rodsW + (rodsW && cubesW ? GAP * 2 : 0);
  c.forEach((k, i) => {
    const col = Math.floor(i / 5), row = i % 5;
    body += cubeSvg(k, cx + col * (U + 4), height - 1.5 - U - row * (U + 4), mainColor(cubes || rods));
  });
  const tens = count(rods, "PKN"), ones = count(cubes, "PK");
  return h("div", { class: "pic-item" },
    fromSvg(`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`, "blocks",
      `${tens} ${tens === 1 ? "ten" : "tens"} and ${ones} ${ones === 1 ? "one" : "ones"}`),
    labelEl(label));
}

// ---------- Equal groups and number cards ----------

function groups({ boxes, value, label }) {
  return h("div", { class: "pic-item" },
    h("div", { class: `groups ${boxes.length > 5 ? "two-rows" : ""}`, style: `--n:${Math.min(5, boxes.length)}`, role: "img",
      "aria-label": `${count(boxes, "PK")} groups of ${value}` },
      [...boxes].map(c => {
        const k = c.toUpperCase();
        return h("span", { class: `group ${k === "P" ? "p" : k === "K" ? "k" : "g"}`, ...MOVE(c),
          style: k in SOFT ? `background:${SOFT[k]}` : null }, value,
          c === "g" ? h("span", { class: "group poof", style: `background:${SOFT[mainColor(boxes)]}` }, value) : null);
      })),
    labelEl(label));
}

function cards({ cards: list }) {
  return h("div", { class: "pic-item" },
    h("div", { class: "num-cards" },
      list.map(c => c.op
        ? op(c.t)
        : h("span", { class: "num-card-wrap" },
            c.t?.ask
              ? h("span", { class: `num-card ask-card ${GIVEN[c.t.ask] ? (GIVEN[c.t.ask].ok ? "right" : "missed") : "g"}` }, GIVEN[c.t.ask]?.value ?? "?")
              : h("span", { class: `num-card ${c.hl ? "hl" : ""} ${c.ghost ? "g" : ""}`, ...(c.hl ? { "data-arrive": "" } : {}) }, c.t),
            c.note ? h("span", { class: "note" }, c.note) : null))));
}

// `pending`: the picture is about to be animated (math-motion.js animatePicture), so its arrivals
// start hidden instead of flashing in their place for a moment.
export function picture(spec, given = {}, { pending = false } = {}) {
  if (!spec) return null;
  GIVEN = given;
  let body;
  if (spec.kind === "frames") body = withOps(spec.frames.map(frame), spec.ops);
  else if (spec.kind === "blocks") body = withOps(spec.groups.map(blocks), spec.ops);
  else if (spec.kind === "groups") body = groups(spec);
  else if (spec.kind === "cards") body = cards(spec);
  else return null;
  const pic = h("div", { class: `picture pic-${spec.kind} ${pending ? "pending" : ""}` }, body);
  if (!spec.caption) return pic;
  return h("div", { class: "picture-wrap" }, pic, h("div", { class: "pic-caption" }, text(spec.caption)));
}

// Shrinks a picture to fit its box (used for the smaller step pictures in "try it"). Call it once
// the box is on the page; it measures the picture at full size, then zooms it down.
// Returns a promise that resolves once it is sized.
export function fitPicture(box) {
  const pic = box.firstElementChild;
  if (!pic) return Promise.resolve();
  return new Promise(done => requestAnimationFrame(() => {
    pic.style.zoom = "";
    const w = pic.scrollWidth, ht = pic.scrollHeight;
    const cs = getComputedStyle(box);
    const roomW = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const roomH = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (w && ht && roomW > 0 && roomH > 0) {
      const z = Math.min(1, roomW / w, roomH / ht);
      if (z < 1) pic.style.zoom = String(Math.floor(z * 100) / 100);
    }
    done();
  }));
}
