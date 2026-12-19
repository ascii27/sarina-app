// The picture under the steps in "try it" (and "Show trick"): the idea of one step, drawn in the
// problem's own numbers, that changes with the numbers she types. A right number fills its spot in
// green; a number that is not quite right shows in pink, and where it can, the picture shows what
// her number means (3 dots moved into a frame with room for 2: one is left over).
//
//   stepPicture(trick, vars, line, given) → a picture spec for math-pictures.js
//     trick  the problem's trick (lib/math.js), vars its numbers (problem.vars from the server)
//     line   which step line (0, 1, ...)
//     given  { <box name>: { value, ok } } for the boxes she has answered
//
// A spot for a box is { ask: "<box name>" } in a label, a card or the caption under the picture.
// Before she answers it shows "?", so a picture never gives its step's box away.
// Letters as in math-pictures.js: P purple (first number), K pink (second), G dashed (empty or taken).
// Lowercase letters move when the picture changes: "k" dots slide in from the "g" spots they left
// (her pink dots moving into the frame), and a "g" with nothing arriving floats away (taken away).

const rep = (c, n) => c.repeat(Math.max(0, Math.min(40, n)));
const ask = name => ({ ask: name });
const frames = (list, ops) => ({ kind: "frames", frames: list, ops: ops ?? list.slice(1).map(() => "+") });
const blocks = (list, ops) => ({ kind: "blocks", groups: list, ops: ops ?? list.slice(1).map(() => "+") });
const groups = (boxes, value, label) => ({ kind: "groups", boxes, value: String(value), label });
const cards = list => ({ kind: "cards", cards: list.map(c => typeof c === "string" ? { t: c, op: true } : c) });
const num = (n, c, label = n, gap = 0) => ({ rods: rep(c, Math.floor(n / 10)), cubes: rep(c, n % 10) + rep("G", gap), label });
const caption = (spec, ...parts) => ({ ...spec, caption: parts });

// "b is close to [R]": b, then the dashed ones it takes to get to her number (or to the next ten).
function closeTo(n, c, R, given) {
  const r = given.R?.value;
  if (r == null) return caption(blocks([num(n, c, n, R - n)]), n, " is close to ", ask("R"));
  if (r > n && r - n <= 20) return caption(blocks([num(n, c, n, r - n)]), n, " + ", r - n, " = ", ask("R"));
  if (r > n) return caption(blocks([num(n, c)]), n, " + ", r - n, " = ", ask("R"));
  return caption(blocks([num(n, c)]), ask("R"), " is not more than ", n);
}

const PICTURES = {
  // 8 + 6: move pink dots into the purple frame to fill it up.
  make10({ a, b, ten, need, rest }, line, given) {
    const small = a < 10;
    const item = (fill, label) => small ? { cells: fill.ones, label } : { rods: fill.rods, cubes: fill.ones, label };
    const pic = small ? frames : blocks;
    const rods = rep("P", Math.floor(a / 10)), ones = rep("P", a % 10);
    if (line === 0) {
      // Her number of pink dots moves over: some may not fit (left over), or spots may stay empty.
      const moved = Math.min(given.need?.value ?? 0, b);
      const fits = Math.min(moved, need), over = moved - fits;
      const list = [
        item({ rods, ones: ones + rep("k", fits) + rep("G", need - fits) }, [a, " + ", ask("need")]),
        item({ ones: rep("g", moved) + rep("K", b - moved) }, [ask("rest"), " left"]),
      ];
      if (over > 0) list.push({ ...item({ ones: rep("k", over) }, "too many"), loose: true });
      return pic(list, list.length > 2 ? ["+", ""] : ["+"]);
    }
    const full = item({ rods, ones: ones + rep("K", need) }, line === 1 ? [ask("ten")] : ten);
    const spec = pic([full, item({ ones: rep("K", rest) }, rest)]);
    return line === 1 ? spec : caption(spec, ten, " + ", rest, " = ", ask("answer"));
  },

  // 34 + 17: tens first, then ones, then together.
  leftToRight({ at, bt, ao, bo, tens, ones }, line) {
    if (line === 0) return caption(blocks([{ rods: rep("P", at / 10), label: at }, { rods: rep("K", bt / 10), label: bt }]), at, " + ", bt, " = ", ask("tens"));
    if (line === 1) return caption(blocks([{ cubes: rep("P", ao), label: ao }, { cubes: rep("K", bo), label: bo }]), ao, " + ", bo, " = ", ask("ones"));
    return caption(blocks([{ rods: rep("P", at / 10) + rep("K", bt / 10), label: tens }, { cubes: rep("P", ao) + rep("K", bo), label: ones }]),
      tens, " + ", ones, " = ", ask("answer"));
  },

  // 47 + 9: add 10 instead, then take the extra away.
  roundAdd({ a, b, R, d, up }, line, given) {
    if (line === 0) return closeTo(b, "K", R, given);
    if (line === 1) return caption(blocks([num(a, "P"), num(R, "K")]), a, " + ", R, " = ", ask("up"));
    const ones = a % 10, broken = ones < d; // not enough ones: a pink ten breaks into ones
    return caption(blocks([{
      rods: rep("P", Math.floor(a / 10)) + rep("K", R / 10 - (broken ? 1 : 0)),
      cubes: broken ? rep("P", ones) + rep("K", 10 - d) + rep("g", d) : rep("P", ones - d) + rep("g", d),
      label: `take ${d} away`,
    }]), up, " − ", d, " = ", ask("answer"));
  },

  // 63 − 29: take away 30, then give 1 back.
  roundSub({ a, b, R, d, down }, line, given) {
    if (line === 0) return closeTo(b, "K", R, given);
    if (line === 1) {
      return caption(blocks([{ rods: rep("P", Math.floor(a / 10) - R / 10) + rep("g", R / 10), cubes: rep("P", a % 10), label: `take ${R} away` }]),
        a, " − ", R, " = ", ask("down"));
    }
    return caption(blocks([num(down, "P"), { cubes: rep("K", d), label: d }]), down, " + ", d, " = ", ask("answer"));
  },

  // 24 × 3: tens times, ones times, then add.
  breakApart({ b, at, ao, x, y }, line) {
    if (line === 0) return caption(groups(rep("P", b), at, `${b} groups of ${at}`), at, " × ", b, " = ", ask("x"));
    if (line === 1) return caption(groups(rep("K", b), ao, `${b} groups of ${ao}`), ao, " × ", b, " = ", ask("y"));
    return cards([{ t: x, note: `${at} × ${b}` }, "+", { t: y, note: `${ao} × ${b}` }, "=", { t: ask("answer") }]);
  },

  // 48 × 5: times 10, then half.
  times5({ a, ten }, line) {
    if (line === 0) return caption(groups(rep("P", 10), a, `10 groups of ${a}`), a, " × 10 = ", ask("ten"));
    return caption(groups(rep("P", 5) + rep("g", 5), a, "Half of them: 5 groups"), "Half of ", ten, " = ", ask("answer"));
  },

  // 9 × 23: 10 groups, then take one group away.
  times9({ b, ten }, line) {
    if (line === 0) return caption(groups(rep("P", 9) + "K", b, "9 groups and 1 more make 10"), "10 × ", b, " = ", ask("ten"));
    return caption(groups(rep("P", 9) + "g", b, "Take 1 group away"), ten, " − ", b, " = ", ask("answer"));
  },

  // 11 × 25: the digits' sum goes in the middle.
  times11({ b, bt, bo, mid }, line) {
    if (line === 0) return cards([{ t: bt }, { t: ask("mid"), note: `${bt} + ${bo}` }, { t: bo }]);
    return caption(cards([{ t: bt }, { t: mid, hl: true, note: `${bt} + ${bo}` }, { t: bo }]), "11 × ", b, " = ", ask("answer"));
  },

  // 16 × 25: half of one, double the other.
  doubleHalve({ a, b, ha, db }, line) {
    if (line === 0) return cards([{ t: a, note: "cut in half" }, "→", { t: ask("ha"), note: `half of ${a}` }]);
    if (line === 1) return cards([{ t: b, note: "double it" }, "→", { t: ask("db"), note: `double ${b}` }]);
    return cards([{ t: ha, hl: true, note: `half of ${a}` }, "×", { t: db, hl: true, note: `double ${b}` }, "=", { t: ask("answer") }]);
  },

  // 59 × 7: times 60, then take the extras away.
  roundTimes({ a, b, R, d, big, extra }, line, given) {
    if (line === 0) return closeTo(a, "P", R, given);
    if (line === 1) return caption(groups(rep("K", b), R, `${b} groups of ${R}`), R, " × ", b, " = ", ask("big"));
    if (line === 2) return caption(groups(rep("K", b), d, `${d} extra in each group`), d, " × ", b, " = ", ask("extra"));
    return cards([{ t: big }, "−", { t: extra, note: "the extras" }, "=", { t: ask("answer") }]);
  },
};

export function stepPicture(trick, vars, line, given = {}) {
  const make = PICTURES[trick];
  return make && vars ? make(vars, line, given) : null;
}

// The colors of a trick's numbers in the steps, matching its pictures: p purple, k pink. A number
// she found in an earlier box has no color here: it is green, and it flies down from its box.
export const NUMBER_COLORS = {
  make10: { a: "p", b: "k" },
  leftToRight: { a: "p", at: "p", ao: "p", b: "k", bt: "k", bo: "k" },
  roundAdd: { a: "p", b: "k", d: "k" },
  roundSub: { a: "p", b: "k", d: "k" },
  breakApart: { at: "p", ao: "k" },
  times5: { a: "p" },
  times9: { b: "p" },
  times11: { b: "p", bt: "p", bo: "p" },
  doubleHalve: { a: "p", b: "k" },
  roundTimes: { a: "p" },
};
