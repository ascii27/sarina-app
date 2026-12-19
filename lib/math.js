// Math Meadow rules: problems for each trick, checking answers, stars speed, badges, the daily
// warm-up and which problems come back. Content (names, lessons, step lines, fast times) is in
// data/math.json; this file holds what needs code: how each trick makes problems and the numbers
// in its steps. It lives on the server so a later React Native client can reuse it.
const { isAnswer, gameOf } = require("./progress");

// A problem's key is its sum as she sees it, with ASCII operators: "47+9", "63-29", "9x23".
// History rows store it as `n`, and the server works the answer out from it.
const OPS = { "+": (a, b) => a + b, "-": (a, b) => a - b, "x": (a, b) => a * b };
const SHOW = { "+": "+", "-": "−", "x": "×" };
const MAX = 9999; // the number pad takes 4 digits

const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const even = (rng, lo, hi) => 2 * int(rng, Math.ceil(lo / 2), Math.floor(hi / 2));
const ceil10 = n => Math.ceil(n / 10) * 10;
const tensOf = n => n - (n % 10);

// ---------- Pictures for the steps ----------
// Each step line in "try it" (and "Show trick") comes with a picture of the idea, made from the
// problem's own numbers and drawn by public/js/math-pictures.js (the same kinds as the lessons).
// Purple is the first number, pink the second, "G" a dashed spot (empty or taken away).
// A picture never shows the number its own step asks for: that spot says "?".
const rep = (c, n) => c.repeat(Math.max(0, n));
const frames = (list, op = "+") => ({ kind: "frames", frames: list, ops: list.slice(1).map(() => op) });
const blocks = (list, op = "+") => ({ kind: "blocks", groups: list, ops: list.slice(1).map(() => op) });
const groupsPic = (boxes, value, label) => ({ kind: "groups", boxes, value: String(value), label });
const cards = list => ({ kind: "cards", cards: list.map(c => typeof c === "string" ? { t: c, op: true } : { ...c, t: String(c.t) }) });
// A number as tens rods and ones cubes in one color, then `gap` dashed cubes (the spots to the next ten).
const num = (n, c, label = n, gap = 0) => ({ rods: rep(c, Math.floor(n / 10)), cubes: rep(c, n % 10) + rep("G", gap), label });

// Each trick: its operator, a problem generator gen(rng) → [a, b], fits(a, b) for the problems the
// server accepts, and vars(a, b): the numbers its step lines in math.json use ({a} shows a number,
// [name] is a box she fills in). The answer is added as `answer`, which is always the last box.
const TRICKS = {
  // 8 + 6 = 8 + 2 + 4 = 14 (also 28 + 6 = 30 + 4)
  make10: {
    op: "+",
    gen(rng) {
      const ones = int(rng, 6, 9);
      const a = rng() < 0.5 ? ones : int(rng, 1, 8) * 10 + ones;
      return [a, int(rng, 10 - ones + 1, 9)];
    },
    fits: (a, b) => a % 10 >= 6 && b <= 9 && (a % 10) + b > 10,
    vars(a, b) {
      const ten = ceil10(a), need = ten - a;
      return { a, b, ten, need, rest: b - need };
    },
    pictures({ a, b, ten, need, rest }) {
      if (a < 10) {
        return [
          frames([{ cells: rep("P", a) + rep("G", need), label: a }, { cells: rep("K", b), label: b }]),
          frames([{ cells: rep("P", a) + rep("K", need), label: "?" }, { cells: rep("G", need) + rep("K", rest), label: rest }]),
          frames([{ cells: rep("P", a) + rep("K", need), label: ten }, { cells: rep("K", rest), label: rest }]),
        ];
      }
      const rods = rep("P", Math.floor(a / 10)), ones = rep("P", a % 10);
      return [
        blocks([{ rods, cubes: ones + rep("G", need), label: a }, { cubes: rep("K", b), label: b }]),
        blocks([{ rods, cubes: ones + rep("K", need), label: "?" }, { cubes: rep("G", need) + rep("K", rest), label: rest }]),
        blocks([{ rods, cubes: ones + rep("K", need), label: ten }, { cubes: rep("K", rest), label: rest }]),
      ];
    },
  },
  // 34 + 17 = 40 + 11 = 51
  leftToRight: {
    op: "+",
    gen(rng) {
      const num = (lo, hi) => int(rng, lo, hi) * 10 + int(rng, 1, 9);
      return [num(1, 7), num(1, 5)];
    },
    fits: (a, b) => a >= 10 && a <= 99 && b >= 10 && b <= 99,
    vars(a, b) {
      const at = tensOf(a), bt = tensOf(b), ao = a % 10, bo = b % 10;
      return { a, b, at, bt, ao, bo, tens: at + bt, ones: ao + bo };
    },
    pictures: ({ at, bt, ao, bo, tens, ones }) => [
      blocks([{ rods: rep("P", at / 10), label: at }, { rods: rep("K", bt / 10), label: bt }]),
      blocks([{ cubes: rep("P", ao), label: ao }, { cubes: rep("K", bo), label: bo }]),
      blocks([{ rods: rep("P", at / 10) + rep("K", bt / 10), label: tens }, { cubes: rep("P", ao) + rep("K", bo), label: ones }]),
    ],
  },
  // 47 + 9 = 57 − 1 = 56
  roundAdd: {
    op: "+",
    gen(rng) {
      return [int(rng, 2, 8) * 10 + int(rng, 1, 9), int(rng, 0, 3) * 10 + pick(rng, [8, 9])];
    },
    fits: (a, b) => a <= 99 && b % 10 >= 8,
    vars(a, b) {
      const R = ceil10(b), d = R - b;
      return { a, b, R, d, up: a + R };
    },
    pictures({ a, b, R, d, up }) {
      // up − d: take d ones away (breaking a pink ten into ones when there aren't enough).
      const ones = a % 10, broken = ones < d;
      const after = {
        rods: rep("P", Math.floor(a / 10)) + rep("K", R / 10 - (broken ? 1 : 0)),
        cubes: broken ? rep("P", ones) + rep("K", 10 - d) + rep("G", d) : rep("P", ones - d) + rep("G", d),
        label: `${up} − ${d}`,
      };
      return [
        blocks([num(b, "K", b, d)]),
        blocks([num(a, "P"), num(R, "K")]),
        blocks([after]),
      ];
    },
  },
  // 63 − 29 = 63 − 30 + 1 = 34
  roundSub: {
    op: "-",
    gen(rng) {
      const R = int(rng, 1, 5) * 10;
      const b = R - pick(rng, [1, 2]);
      return [int(rng, R / 10 + 1, 9) * 10 + int(rng, 0, 9), b];
    },
    fits: (a, b) => a <= 99 && b % 10 >= 8 && a > b,
    vars(a, b) {
      const R = ceil10(b), d = R - b;
      return { a, b, R, d, down: a - R };
    },
    pictures: ({ a, b, R, d, down }) => [
      blocks([num(b, "K", b, d)]),
      blocks([{ rods: rep("P", Math.floor(a / 10) - R / 10) + rep("G", R / 10), cubes: rep("P", a % 10), label: `${a} − ${R}` }]),
      blocks([num(down, "P"), { cubes: rep("K", d), label: d }]),
    ],
  },
  // 24 × 3 = 60 + 12 = 72
  breakApart: {
    op: "x",
    gen: rng => [int(rng, 1, 4) * 10 + int(rng, 1, 9), int(rng, 3, 9)],
    fits: (a, b) => a >= 10 && a <= 99 && b <= 9,
    vars(a, b) {
      const at = tensOf(a), ao = a % 10;
      return { a, b, at, ao, t1: at / 10, x: at * b, y: ao * b };
    },
    pictures: ({ b, at, ao, x, y }) => [
      groupsPic(rep("P", b), at, `${b} groups of ${at}`),
      groupsPic(rep("K", b), ao, `${b} groups of ${ao}`),
      cards([{ t: x, note: `${at} × ${b}` }, "+", { t: y, note: `${ao} × ${b}` }, "=", { t: "?", ghost: true }]),
    ],
  },
  // 48 × 5 = 480 ÷ 2 = 240
  times5: {
    op: "x",
    gen(rng) {
      let a;
      do a = int(rng, 12, 98); while (a % 10 === 0);
      return [a, 5];
    },
    fits: (a, b) => b === 5 && a <= 99,
    vars: (a, b) => ({ a, b, ten: a * 10 }),
    pictures: ({ a }) => [
      groupsPic(rep("P", 10), a, `10 groups of ${a}`),
      groupsPic(rep("P", 5) + rep("G", 5), a, "Half of them: 5 groups"),
    ],
  },
  // 9 × 23 = 230 − 23 = 207
  times9: {
    op: "x",
    gen(rng) {
      let b;
      do b = int(rng, 12, 99); while (b % 10 === 0);
      return [9, b];
    },
    fits: (a, b) => a === 9 && b <= 99,
    vars: (a, b) => ({ a, b, ten: b * 10 }),
    pictures: ({ b }) => [
      groupsPic(rep("P", 9) + "K", b, `9 groups and 1 more make 10`),
      groupsPic(rep("P", 9) + "G", b, "Take 1 group away"),
    ],
  },
  // 11 × 25 = 2 (2 + 5) 5 = 275. Only numbers whose digits add up to 9 or less.
  times11: {
    op: "x",
    gen(rng) {
      const bt = int(rng, 1, 8);
      return [11, bt * 10 + int(rng, 1, 9 - bt)];
    },
    fits: (a, b) => a === 11 && b >= 10 && b <= 99 && Math.floor(b / 10) + (b % 10) <= 9,
    vars(a, b) {
      const bt = Math.floor(b / 10), bo = b % 10;
      return { a, b, bt, bo, mid: bt + bo };
    },
    pictures: ({ bt, bo, mid }) => [
      cards([{ t: bt }, { t: "?", ghost: true }, { t: bo }]),
      cards([{ t: bt }, { t: mid, hl: true, note: `${bt} + ${bo}` }, { t: bo }]),
    ],
  },
  // 16 × 25 = 8 × 50 = 400
  doubleHalve: {
    op: "x",
    gen(rng) {
      const b = pick(rng, [5, 15, 25, 35, 50]);
      let a;
      do a = b === 5 ? even(rng, 14, 98) : b === 15 || b === 35 ? even(rng, 12, 24) : even(rng, 12, 48);
      while (a % 10 === 0);
      return [a, b];
    },
    fits: (a, b) => a % 2 === 0 && a <= 98 && b % 5 === 0 && b <= 50,
    vars: (a, b) => ({ a, b, ha: a / 2, db: b * 2 }),
    pictures: ({ a, b, ha, db }) => [
      cards([{ t: a, note: "cut in half" }, "×", { t: b }]),
      cards([{ t: ha, hl: true, note: `half of ${a}` }, "×", { t: b, note: "double it" }]),
      cards([{ t: ha, hl: true, note: `half of ${a}` }, "×", { t: db, hl: true, note: `double ${b}` }]),
    ],
  },
  // 59 × 7 = 420 − 7 = 413
  roundTimes: {
    op: "x",
    gen: rng => [int(rng, 1, 9) * 10 + pick(rng, [8, 9]), int(rng, 3, 9)],
    fits: (a, b) => a % 10 >= 8 && a <= 99 && b <= 9,
    vars(a, b) {
      const R = ceil10(a), d = R - a;
      return { a, b, R, R1: R / 10, d, big: R * b, extra: d * b };
    },
    pictures: ({ a, b, R, d, big, extra }) => [
      blocks([num(a, "P", a, d)]),
      groupsPic(rep("K", b), R, `${b} groups of ${R}`),
      groupsPic(rep("K", b), d, `${d} extra in each of the ${b} groups`),
      cards([{ t: big }, "−", { t: extra, note: "the extras" }, "=", { t: "?", ghost: true }]),
    ],
  },
};

// The numbers in one problem, plus its answer.
function solve(trick, a, b) {
  const t = TRICKS[trick];
  return { ...t.vars(a, b), answer: OPS[t.op](a, b) };
}

// "{a} + {b} = [need]" → [{ t: "8 + 6 = " }, { box: 2, name: "need" }]
function fillLine(template, vars) {
  const out = [];
  const re = /\{(\w+)\}|\[(\w+)\]|([^{[]+)/g;
  let m;
  while ((m = re.exec(template))) {
    if (m[1]) out.push({ t: String(vars[m[1]]) });
    else if (m[2]) out.push({ box: vars[m[2]], name: m[2] });
    else out.push({ t: m[3] });
  }
  // Join neighbouring text pieces.
  return out.reduce((acc, p) => {
    const last = acc[acc.length - 1];
    if (p.t != null && last && last.t != null) last.t += p.t; else acc.push({ ...p });
    return acc;
  }, []);
}
const fillText = (template, vars) => template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));

// A problem as the app shows it: the sum, and the steps (lines with boxes) for "try it" and "Show trick".
function problem(unit, a, b) {
  const t = TRICKS[unit.trick];
  const vars = solve(unit.trick, a, b);
  const pics = t.pictures?.(vars);
  return {
    unit: unit.id,
    n: `${a}${t.op}${b}`,
    text: `${a} ${SHOW[t.op]} ${b}`,
    steps: unit.steps.map((s, i) => ({ line: fillLine(s.line, vars), hint: fillText(s.hint, vars), picture: pics?.[i] ?? null })),
  };
}

// Is this problem one the trick makes? (its operator, and numbers that fit its rule)
const fitsTrick = (trick, { a, op, b }) => op === TRICKS[trick].op && TRICKS[trick].fits(a, b);

// "47+9" → { a: 47, op: "+", b: 9 }, or null.
function parseKey(n) {
  const m = typeof n === "string" && n.match(/^(\d{1,4})([+\-x])(\d{1,4})$/);
  return m ? { a: Number(m[1]), op: m[2], b: Number(m[3]) } : null;
}

const unitById = (content, id) => content.units.find(u => u.id === id);

// ---------- History ----------

const MODES = ["try", "speedy", "warmup"];
const isMath = r => isAnswer(r) && gameOf(r) === "math";
const isFirstTry = r => r.try === 1;
// Right and fast with no hint: what earns 2 stars and counts toward a badge.
const isGood = r => r.ok && r.fast && !r.hint && isFirstTry(r);

// Per unit, the fast-right first tries in each speedy round (session).
function speedyRounds(rows) {
  const byUnit = new Map();
  for (const r of rows) {
    if (!isMath(r) || r.mode !== "speedy") continue;
    const sessions = byUnit.get(r.unit) ?? new Map();
    sessions.set(r.session, (sessions.get(r.session) || 0) + (isGood(r) ? 1 : 0));
    byUnit.set(r.unit, sessions);
  }
  return byUnit;
}
const bestRound = (rounds, unit) => Math.max(0, ...(rounds.get(unit)?.values() ?? []));

// Problems that should come back: her latest first try at them (in speedy or the warm-up) was
// missed, slow or used a hint. Most recent first, each with how many times it went that way lately.
function toReview(rows, unitIds) {
  const latest = new Map();
  for (const r of rows) {
    if (!isMath(r) || r.mode === "try" || !isFirstTry(r) || !unitIds.includes(r.unit)) continue;
    const key = `${r.unit}:${r.n}`;
    const s = latest.get(key) ?? { unit: r.unit, n: r.n, bad: 0, good: false, t: r.t };
    s.good = isGood(r);
    s.bad = s.good ? 0 : s.bad + 1;
    s.t = r.t;
    latest.delete(key); // keep the map in order of last answer
    latest.set(key, s);
  }
  return [...latest.values()].filter(s => !s.good).reverse();
}

// Right answers in "try it" per unit. After `learnedAfter` of them the trick counts as learned,
// so it can show up in the daily warm-up.
function tryRight(rows) {
  const count = new Map();
  for (const r of rows) if (isMath(r) && r.mode === "try" && r.ok) count.set(r.unit, (count.get(r.unit) || 0) + 1);
  return count;
}

// Her day, in her own time zone. `tz` is the app's Date.getTimezoneOffset() (minutes behind UTC).
const dayOf = (iso, tz) => new Date(Date.parse(iso) - tz * 60_000).toISOString().slice(0, 10);

// The warm-up is done today once a warm-up round today got through all its problems.
function warmupDoneToday(rows, size, tz, now) {
  const today = dayOf(now.toISOString(), tz);
  const finished = new Map();
  for (const r of rows) {
    if (!isMath(r) || r.mode !== "warmup" || dayOf(r.t, tz) !== today) continue;
    if (!r.ok && r.try < 2) continue; // still trying this one
    const set = finished.get(r.session) ?? new Set();
    set.add(r.n);
    finished.set(r.session, set);
  }
  return [...finished.values()].some(s => s.size >= size);
}

// Math Meadow for the menus: each trick with how far she got, plus the warm-up.
function meadow(content, rows, { tz = 0, now = new Date() } = {}) {
  const rounds = speedyRounds(rows);
  const tried = tryRight(rows);
  const seen = new Set(rows.filter(r => r.type === "lesson" && r.game === "math").map(r => r.unit));
  const { badgeFast, learnedAfter, speedy, warmup } = content.rounds;
  const units = content.units.map(u => {
    const best = bestRound(rounds, u.id);
    return {
      id: u.id, name: u.name, example: u.example, tip: u.tip,
      seen: seen.has(u.id),
      tryRight: tried.get(u.id) || 0,
      learned: (tried.get(u.id) || 0) >= learnedAfter,
      bestFast: best,
      badge: best >= badgeFast,
    };
  });
  return {
    units,
    learned: units.filter(u => u.learned).map(u => u.id),
    badges: units.filter(u => u.badge).length,
    rounds: { speedy, badgeFast, warmup },
    warmupDoneToday: warmupDoneToday(rows, warmup, tz, now),
  };
}

// ---------- Rounds ----------

// Fresh problems for a unit, skipping keys already used.
function fresh(unit, count, used, rng) {
  const out = [];
  for (let tries = 0; out.length < count && tries < count * 50; tries++) {
    const [a, b] = TRICKS[unit.trick].gen(rng);
    const p = problem(unit, a, b);
    if (used.has(p.n)) continue;
    used.add(p.n);
    out.push(p);
  }
  return out;
}

const fromKey = (content, unitId, n) => {
  const unit = unitById(content, unitId), k = parseKey(n);
  if (!unit || !k || !fitsTrick(unit.trick, k)) return null;
  return problem(unit, k.a, k.b);
};

function shuffle(list, rng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// A round for one trick. "try": fresh problems with steps. "speedy": up to 4 of 10 are problems she
// was slow on or missed, so those come back more often.
function round(content, rows, unitId, mode, rng = Math.random) {
  const unit = unitById(content, unitId);
  if (!unit || !TRICKS[unit.trick] || (mode !== "try" && mode !== "speedy")) return null;
  const size = content.rounds[mode];
  const used = new Set();
  const back = mode === "speedy"
    ? toReview(rows, [unit.id]).slice(0, Math.floor(size * 0.4)).map(s => fromKey(content, s.unit, s.n)).filter(Boolean)
    : [];
  back.forEach(p => used.add(p.n));
  return shuffle([...back, ...fresh(unit, size - back.length, used, rng)], rng);
}

// The daily warm-up: 6 problems mixed from the tricks she has learned (the first trick if none yet).
// Up to 2 are ones to practise again; the rest take turns between her tricks.
function warmupRound(content, rows, rng = Math.random) {
  const size = content.rounds.warmup;
  const ready = content.units.filter(u => TRICKS[u.trick]).map(u => u.id);
  let learned = meadow(content, rows).learned.filter(id => ready.includes(id));
  if (!learned.length) learned = [ready[0]];
  const used = new Set();
  const back = toReview(rows, learned).slice(0, Math.floor(size / 3))
    .map(s => fromKey(content, s.unit, s.n)).filter(Boolean);
  back.forEach(p => used.add(p.n));
  const order = shuffle(learned, rng);
  const out = [...back];
  for (let i = 0; out.length < size && i < size * 4; i++) {
    out.push(...fresh(unitById(content, order[i % order.length]), 1, used, rng));
  }
  return shuffle(out, rng);
}

// ---------- Answers ----------

// Checks one math answer: { unit, mode, n, chosen, ms }. Returns { error } or { ok, fast, hint, chosen, extra }.
// `hint` is true for "try it" answers: the steps are a hint.
// The server works the answer out from the problem key; it never trusts the app's answer.
function check(content, { unit: unitId, mode, n, chosen, ms }) {
  const unit = unitById(content, unitId);
  if (!unit || !TRICKS[unit.trick]) return { error: "unknown unit" };
  if (!MODES.includes(mode)) return { error: "unknown mode" };
  const k = parseKey(n);
  if (!k || !fitsTrick(unit.trick, k)) return { error: "unknown problem" };
  const value = typeof chosen === "string" && /^\d{1,4}$/.test(chosen) ? Number(chosen) : chosen;
  if (!Number.isInteger(value) || value < 0 || value > MAX) return { error: "unknown choice" };
  const answer = OPS[k.op](k.a, k.b);
  const fast = Number.isFinite(ms) && ms <= unit.fastMs;
  return { ok: value === answer, fast, hint: mode === "try", extra: { unit: unit.id, mode, fast }, chosen: value };
}

// Did this answer just earn the unit's badge? (the badgeFast-th fast right answer in one speedy round)
function badgeNow(content, rowsBefore, row) {
  if (!isMath(row) || row.mode !== "speedy" || !isGood(row)) return false;
  const rounds = speedyRounds(rowsBefore);
  const need = content.rounds.badgeFast;
  if (bestRound(rounds, row.unit) >= need) return false;
  return (rounds.get(row.unit)?.get(row.session) || 0) + 1 >= need;
}

module.exports = {
  TRICKS, MODES, solve, problem, parseKey, fillLine, meadow, round, warmupRound, check, badgeNow, toReview, dayOf,
};
