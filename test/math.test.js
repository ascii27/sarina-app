// Math Meadow rules (lib/math.js) against the real data/math.json. Run with `npm test`.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const math = require("../lib/math");
const progress = require("../lib/progress");

const content = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "math.json"), "utf8"));

// A small seeded random number generator, so failures can be repeated.
function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

let clock = Date.parse("2026-12-18T09:00:00Z");
const row = (over) => ({
  t: new Date(clock += 1000).toISOString(), session: "s", label: "", game: "math",
  try: 1, ms: 1000, hint: false, fast: true, ok: true, stars: 2, mode: "speedy", ...over,
});
const OP = { "+": (a, b) => a + b, "-": (a, b) => a - b, "x": (a, b) => a * b };

test("math.json: every unit has a trick, 3 to 5 lesson steps and step lines", () => {
  const ids = content.units.map(u => u.id);
  assert.deepEqual(ids, ids.map((_, i) => i + 1), "units are numbered 1, 2, 3, ...");
  for (const u of content.units) {
    assert.ok(math.TRICKS[u.trick], `unit ${u.id}: unknown trick ${u.trick}`);
    assert.ok(u.lesson.length >= 3 && u.lesson.length <= 5, `unit ${u.id}: ${u.lesson.length} lesson steps`);
    assert.ok(u.fastMs >= 3000 && u.fastMs <= 10000, `unit ${u.id}: fastMs ${u.fastMs}`);
    assert.ok(u.rule && u.name && u.example && u.tip);
    for (const s of u.lesson) {
      assert.ok(s.equation && s.title && s.body && s.tip, `unit ${u.id}: lesson step text`);
      assert.ok(["frames", "blocks", "groups", "cards"].includes(s.picture?.kind), `unit ${u.id}: picture kind`);
    }
    assert.match(u.steps.at(-1).line, /\[answer\]\s*$/, `unit ${u.id}: the last box is the answer`);
  }
});

test("every trick makes problems whose steps add up", () => {
  const rng = seeded(7);
  for (const u of content.units) {
    const t = math.TRICKS[u.trick];
    for (let i = 0; i < 400; i++) {
      const [a, b] = t.gen(rng);
      const p = math.problem(u, a, b);
      const answer = OP[t.op](a, b);
      assert.equal(p.n, `${a}${t.op}${b}`);
      const boxes = p.steps.flatMap(s => s.line.filter(x => x.box != null));
      assert.equal(boxes.at(-1).box, answer, `${u.trick} ${p.n}: last box is the answer`);
      for (const bx of boxes) assert.ok(Number.isInteger(bx.box) && bx.box >= 0 && bx.box <= 9999, `${u.trick} ${p.n}: box ${bx.box}`);
      const text = JSON.stringify(p.steps);
      assert.ok(!/undefined|NaN/.test(text), `${u.trick} ${p.n}: ${text}`);
      assert.ok(!/[{}[\]]/.test(p.steps.map(s => s.hint).join("")), `${u.trick}: hint has an unfilled name`);
      const checked = math.check(content, { unit: u.id, mode: "speedy", n: p.n, chosen: answer, ms: 1 });
      assert.equal(checked.ok, true, `${u.trick} ${p.n}: the server accepts its own problems`);
    }
  }
});

// What a step picture shows: its dots or blocks, the numbers written on it, and its answer spots.
const countOf = (s, set = "PKN") => [...(s || "")].filter(c => set.includes(c.toUpperCase())).length;
const parts = t => Array.isArray(t) ? t : [t];
function shown(pic) {
  const items = pic.kind === "frames" ? pic.frames.map(f => ({ label: f.label, count: countOf(f.cells, "PK") }))
    : pic.kind === "blocks" ? pic.groups.map(g => ({ label: g.label, count: countOf(g.rods) * 10 + countOf(g.cubes, "PK") }))
    : pic.kind === "groups" ? [{ label: pic.value }]
    : pic.cards.filter(c => !c.op).map(c => ({ label: c.t }));
  const all = [...items.flatMap(i => parts(i.label)), ...parts(pic.caption || [])];
  return { items, numbers: all.filter(x => x != null && !x.ask).map(String), asks: all.filter(x => x?.ask).map(x => x.ask) };
}

test("every step has a picture with a spot for each of its boxes, and it never gives a box away", async () => {
  const { stepPicture } = await import(path.join(__dirname, "..", "public", "js", "math-step-pictures.js"));
  const rng = seeded(11);
  for (const u of content.units) {
    const t = math.TRICKS[u.trick];
    for (let i = 0; i < 300; i++) {
      const [a, b] = t.gen(rng);
      const p = math.problem(u, a, b);
      assert.equal(p.trick, u.trick);
      const known = new Set([a, b].map(String));
      p.steps.forEach((s, line) => {
        const where = `${u.trick} ${p.n} step ${line + 1}`;
        const names = s.line.filter(x => x.box != null).map(x => x.name);
        const before = stepPicture(p.trick, p.vars, line, {});
        assert.ok(["frames", "blocks", "groups", "cards"].includes(before?.kind), `${where}: picture kind`);
        assert.ok(!/undefined|NaN/.test(JSON.stringify(before)), `${where}: ${JSON.stringify(before)}`);
        const view = shown(before);
        // Every box on the line has a spot in the picture, and the picture asks for nothing else.
        assert.deepEqual([...new Set(view.asks)].sort(), [...names].sort(), `${where}: spots`);
        // The dots and blocks match the numbers under them.
        for (const it of view.items) if (/^\d+$/.test(String(it.label)) && it.count != null) assert.equal(it.count, Number(it.label), `${where}: ${it.label}`);
        // Numbers written on it are ones she already has: in the line's text or an earlier box.
        for (const x of s.line) if (x.t) for (const m of x.t.match(/\d+/g) || []) known.add(m);
        const asks = s.line.filter(x => x.box != null).map(x => String(x.box)).filter(v => !known.has(v));
        for (const n of view.numbers) assert.ok(!asks.includes(n), `${where}: the picture shows the box ${n}`);
        for (const x of s.line) if (x.box != null) known.add(String(x.box));
        // With her numbers in it (right, or one off), it still draws.
        for (const off of [0, 1, -1]) {
          const given = Object.fromEntries(s.line.filter(x => x.box != null).map(x => [x.name, { value: Math.max(0, x.box + off), ok: off === 0 }]));
          const pic = stepPicture(p.trick, p.vars, line, given);
          assert.ok(pic && !/undefined|NaN/.test(JSON.stringify(pic)), `${where} (${off}): ${JSON.stringify(pic)}`);
          if (pic.kind === "frames") for (const f of pic.frames) assert.ok(f.cells.length <= 10, `${where}: a ten-frame has 10 spots`);
        }
      });
    }
  }
});

test("a step picture shows what her number means", async () => {
  const { stepPicture } = await import(path.join(__dirname, "..", "public", "js", "math-step-pictures.js"));
  const make10 = math.problem(content.units[0], 8, 6);
  const dots = pic => pic.frames.map(f => f.cells);
  // 8 + 6: before, 2 empty spots; with 2 moved, the frame is full; with 3, one is left over.
  // Moved dots are lowercase: they fly from the spots they left ("g") into the frame ("k").
  assert.deepEqual(dots(stepPicture("make10", make10.vars, 0, {})), ["PPPPPPPPGG", "KKKKKK"]);
  assert.deepEqual(dots(stepPicture("make10", make10.vars, 0, { need: { value: 2, ok: true } })), ["PPPPPPPPkk", "ggKKKK"]);
  assert.deepEqual(dots(stepPicture("make10", make10.vars, 0, { need: { value: 3, ok: false } })), ["PPPPPPPPkk", "gggKKK", "k"]);
  assert.deepEqual(dots(stepPicture("make10", make10.vars, 0, { need: { value: 1, ok: false } })), ["PPPPPPPPkG", "gKKKKK"]);
  // 47 + 29: "29 is close to 31" shows the 2 it takes to get to 31.
  const add = math.problem(content.units[2], 47, 29);
  const pic = stepPicture("roundAdd", add.vars, 0, { R: { value: 31, ok: false } });
  assert.equal(pic.groups[0].cubes, "KKKKKKKKKGG");
  assert.deepEqual(pic.caption, [29, " + ", 2, " = ", { ask: "R" }]);
});

test("units 1 to 10 are all here, in the ticket's order", () => {
  assert.deepEqual(content.units.map(u => u.trick),
    ["make10", "leftToRight", "roundAdd", "roundSub", "breakApart", "times5", "times9", "times11", "doubleHalve", "roundTimes"]);
});

test("each trick's steps follow its rule", () => {
  const rng = seeded(3);
  const vars = (trick) => { const [a, b] = math.TRICKS[trick].gen(rng); return math.solve(trick, a, b); };
  for (let i = 0; i < 300; i++) {
    const m = vars("make10");
    assert.ok(m.need >= 1 && m.need <= 4 && m.rest >= 1 && m.ten % 10 === 0, JSON.stringify(m));
    const r = vars("roundAdd");
    assert.ok([1, 2].includes(r.d) && r.up - r.d === r.answer);
    const s = vars("roundSub");
    assert.ok(s.answer > 0 && s.down + s.d === s.answer);
    const l = vars("leftToRight");
    assert.equal(l.tens + l.ones, l.answer);
    const e = vars("times11");
    assert.ok(e.mid <= 9 && e.answer === e.bt * 100 + e.mid * 10 + e.bo, "11 × ab = a (a+b) b");
    const h = vars("doubleHalve");
    assert.ok(Number.isInteger(h.ha) && h.ha * h.db === h.answer);
    const r10 = vars("roundTimes");
    assert.ok(r10.big - r10.extra === r10.answer && [1, 2].includes(r10.d));
    const b5 = vars("breakApart");
    assert.equal(b5.x + b5.y, b5.answer);
  }
});

test("check: the server works out the answer from the problem", () => {
  const ok = math.check(content, { unit: 3, mode: "speedy", n: "47+9", chosen: "56", ms: 2000 });
  assert.equal(ok.ok, true);
  assert.equal(ok.fast, true);
  assert.equal(ok.chosen, 56);
  assert.equal(math.check(content, { unit: 3, mode: "speedy", n: "47+9", chosen: 57, ms: 2000 }).ok, false);
  assert.equal(math.check(content, { unit: 3, mode: "speedy", n: "47+9", chosen: 56, ms: 6001 }).fast, false);
  assert.equal(math.check(content, { unit: 3, mode: "speedy", n: "47+9", chosen: 56 }).fast, false, "no time, not fast");
  assert.equal(math.check(content, { unit: 3, mode: "try", n: "47+9", chosen: 56, ms: 1 }).hint, true, "try it is a hint");
  assert.ok(math.check(content, { unit: 3, mode: "speedy", n: "47-9", chosen: 38 }).error, "wrong operator for the trick");
  assert.ok(math.check(content, { unit: 99, mode: "speedy", n: "47+9", chosen: 56 }).error);
  assert.ok(math.check(content, { unit: 3, mode: "race", n: "47+9", chosen: 56 }).error);
  assert.ok(math.check(content, { unit: 3, mode: "speedy", n: "47+9", chosen: "12345" }).error);
  assert.ok(math.check(content, { unit: 3, mode: "speedy", n: "47+9", chosen: -1 }).error);
  assert.ok(math.check(content, { unit: 3, mode: "speedy", n: "47+9;", chosen: 56 }).error);
  assert.ok(math.check(content, { unit: 8, mode: "speedy", n: "11x99", chosen: 1089 }).error, "times 11: digits add up to 9 or less");
  assert.ok(math.check(content, { unit: 6, mode: "speedy", n: "48x6", chosen: 288 }).error, "times 5 needs a 5");
  assert.equal(math.check(content, { unit: 10, mode: "speedy", n: "59x7", chosen: 413, ms: 9000 }).fast, true, "10 s for two-digit times");
});

test("stars: 2 for fast with no hint, 1 for any other right answer", () => {
  const s = (o) => progress.starsForAnswer({ ok: true, attempt: 1, hint: false, fast: true, ...o });
  assert.equal(s({}), 2);
  assert.equal(s({ fast: false }), 1);
  assert.equal(s({ hint: true }), 1);
  assert.equal(s({ attempt: 2 }), 1);
  assert.equal(s({ ok: false }), 0);
  // Kanji answers have no timer: unchanged.
  assert.equal(progress.starsForAnswer({ ok: true, attempt: 1, hint: false }), 2);
});

test("slow and missed problems come back in the next speedy round", () => {
  const rows = [
    row({ unit: 3, n: "47+9", ok: false, stars: 0 }),        // missed
    row({ unit: 3, n: "52+19", fast: false, stars: 1 }),      // slow
    row({ unit: 3, n: "33+8", hint: true, stars: 1 }),        // needed the trick
    row({ unit: 3, n: "61+29" }),                             // fast: stays away
    row({ unit: 3, n: "70+18", ok: false, stars: 0 }),        // missed, then fast later
    row({ unit: 3, n: "70+18", session: "s2" }),
    row({ unit: 3, n: "44+9", mode: "try", ok: false, hint: true }), // try-it does not count
    row({ unit: 2, n: "34+17", ok: false }),                  // another trick
  ];
  const back = math.toReview(rows, [3]).map(s => s.n);
  assert.deepEqual(back, ["33+8", "52+19", "47+9"]);
  for (let seed = 1; seed <= 20; seed++) {
    const r = math.round(content, rows, 3, "speedy", seeded(seed));
    assert.equal(r.length, 10);
    assert.equal(new Set(r.map(p => p.n)).size, 10, "no repeats in a round");
    const keys = r.map(p => p.n);
    for (const n of back) assert.ok(keys.includes(n), `${n} comes back`);
  }
  // At most 4 of 10 are repeats, so the round stays fresh.
  const many = Array.from({ length: 9 }, (_, i) => row({ unit: 3, n: `${20 + i}+9`, ok: false }));
  const r = math.round(content, many, 3, "speedy", seeded(1));
  assert.equal(r.filter(p => many.some(m => m.n === p.n)).length, 4);
});

test("try it: 8 fresh problems", () => {
  const r = math.round(content, [], 1, "try", seeded(2));
  assert.equal(r.length, 8);
  assert.ok(r.every(p => p.unit === 1 && p.steps.length === 3));
  assert.equal(math.round(content, [], 1, "race"), null);
  assert.equal(math.round(content, [], 42, "try"), null);
});

test("badge: 8 of 10 right and fast in one speedy round", () => {
  const rows = [];
  const add = (over) => { const r = row({ unit: 1, session: "b1", ...over }); rows.push(r); return r; };
  for (let i = 0; i < 7; i++) add({ n: `${i + 6}+5` });
  add({ n: "9+9", fast: false, stars: 1 });          // slow: does not count
  add({ n: "8+8", hint: true, stars: 1 });           // hint: does not count
  assert.equal(math.meadow(content, rows).units[0].badge, false);
  assert.equal(math.meadow(content, rows).units[0].bestFast, 7);
  const eighth = row({ unit: 1, session: "b1", n: "7+7" });
  assert.equal(math.badgeNow(content, rows, eighth), true);
  rows.push(eighth);
  const m = math.meadow(content, rows);
  assert.equal(m.units[0].badge, true);
  assert.equal(m.badges, 1);
  // Once earned, later rounds don't earn it again.
  assert.equal(math.badgeNow(content, rows, row({ unit: 1, session: "b2", n: "7+7" })), false);
  // A second try that is right does not count.
  assert.equal(math.badgeNow(content, rows.slice(0, 7), row({ unit: 1, session: "b1", n: "7+7", try: 2 })), false);
});

test("learned tricks and the daily warm-up", () => {
  // Nothing learned yet: the warm-up uses the first trick.
  let w = math.warmupRound(content, [], seeded(4));
  assert.equal(w.length, 6);
  assert.ok(w.every(p => p.unit === 1));

  const rows = [];
  for (const unit of [2, 4]) for (let i = 0; i < 8; i++) rows.push(row({ unit, mode: "try", hint: true, n: `${unit}${i}` }));
  const m = math.meadow(content, rows);
  assert.deepEqual(m.learned, [2, 4]);
  for (let seed = 1; seed <= 10; seed++) {
    w = math.warmupRound(content, rows, seeded(seed));
    assert.equal(w.length, 6);
    assert.ok(w.every(p => [2, 4].includes(p.unit)), "only learned tricks");
    assert.ok(w.some(p => p.unit === 2) && w.some(p => p.unit === 4), "mixed");
  }
  // A missed warm-up problem comes back the next day.
  rows.push(row({ unit: 4, mode: "warmup", n: "63-29", ok: false }));
  w = math.warmupRound(content, rows, seeded(1));
  assert.ok(w.some(p => p.n === "63-29"));
});

test("warm-up done today, in her time zone", () => {
  const now = new Date("2026-12-18T20:00:00Z");
  const at = (iso, n, over) => ({ ...row({ unit: 1, mode: "warmup", session: "w", n, ...over }), t: iso });
  const five = [1, 2, 3, 4, 5].map(i => at("2026-12-18T19:00:00Z", `${i}+9`));
  assert.equal(math.meadow(content, five, { now }).warmupDoneToday, false);
  // A missed-twice problem counts as finished; a first miss does not.
  const six = [...five, at("2026-12-18T19:01:00Z", "6+9", { ok: false })];
  assert.equal(math.meadow(content, six, { now }).warmupDoneToday, false);
  six.push(at("2026-12-18T19:01:05Z", "6+9", { ok: false, try: 2 }));
  assert.equal(math.meadow(content, six, { now }).warmupDoneToday, true);
  // 19:00 UTC on Dec 18 is already Dec 19 in Japan (tz -540), and 20:00 UTC is too: still today.
  assert.equal(math.meadow(content, six, { now, tz: -540 }).warmupDoneToday, true);
  // But for someone in Japan at 16:00 UTC Dec 19 (01:00 Dec 20), it was yesterday.
  assert.equal(math.meadow(content, six, { now: new Date("2026-12-19T16:00:00Z"), tz: -540 }).warmupDoneToday, false);
  assert.equal(math.dayOf("2026-12-18T23:30:00Z", 480), "2026-12-18"); // US Pacific
  assert.equal(math.dayOf("2026-12-18T23:30:00Z", -540), "2026-12-19"); // Japan
});

test("lesson rows mark a trick as seen", () => {
  const m = math.meadow(content, [{ t: "2026-12-18T09:00:00Z", type: "lesson", game: "math", unit: 2 }]);
  assert.equal(m.units[1].seen, true);
  assert.equal(m.units[0].seen, false);
  assert.equal(progress.profile([{ type: "lesson", game: "math", unit: 2 }]).stars, 0);
});

// ---------- Motion (ASC-183): the equation path on each lesson step, and moving parts ----------

// Every letter a picture may use: uppercase stays still, lowercase moves (see math-pictures.js).
function letters(pic, where) {
  const ok = (str, set) => assert.ok([...(str || "")].every(c => set.includes(c)), `${where}: letters "${str}"`);
  if (pic.kind === "frames") for (const f of pic.frames) ok(f.cells, "PKGpkg.");
  if (pic.kind === "blocks") for (const g of pic.groups) { ok(g.rods, "PKNGpkg"); ok(g.cubes, "PKGpkg"); }
  if (pic.kind === "groups") ok(pic.boxes, "PKGpkg");
  return JSON.stringify(pic);
}

test("every lesson step has an equation path that matches its equation", async () => {
  const { token, rowText } = await import(path.join(__dirname, "..", "public", "js", "math-motion.js"));
  for (const u of content.units) {
    u.lesson.forEach((s, i) => {
      const where = `unit ${u.id} step ${i + 1}`;
      const show = s.show;
      assert.ok(show && Array.isArray(show.to) && show.to.length, `${where}: show.to`);
      for (const row of [show.from, show.to].filter(Boolean)) {
        for (const t of row) assert.match(t, /^(\d+[pky]?|[+−×÷=?|])$/, `${where}: token "${t}"`);
      }
      // What the path shows is the equation (Eva reads the equation out loud).
      const text = rowText(show.to), both = show.from ? `${rowText(show.from)} ${text}` : text;
      assert.ok(s.equation === text || s.equation === both, `${where}: "${s.equation}" is not "${text}" or "${both}"`);
      // Arrows go from a number in the line above to a number in the new line.
      if (show.moves) assert.ok(show.from, `${where}: moves need a line to come from`);
      for (const m of show.moves || []) {
        assert.ok(m.from.length && m.to.length, `${where}: a move needs both ends`);
        for (const f of m.from) assert.ok(show.from[f] && token(show.from[f]).t.match(/^\d+$/), `${where}: move from ${f}`);
        for (const t of m.to) assert.ok(show.to[t] && token(show.to[t]).t.match(/^\d+$/), `${where}: move to ${t}`);
        if (m.say) assert.ok(m.say.length <= 30, `${where}: label "${m.say}" is short`);
      }
      // Each lesson step explains something: a step with a line above has at least one label.
      if (show.from) assert.ok(show.moves?.some(m => m.say), `${where}: a label on an arrow`);
      letters(s.picture, where);
    });
  }
});

test("a split's parts and a join's sum add up", async () => {
  const { token } = await import(path.join(__dirname, "..", "public", "js", "math-motion.js"));
  const n = s => Number(token(s).t);
  for (const u of content.units) {
    u.lesson.forEach((s, i) => {
      for (const m of s.show.moves || []) {
        if (!m.say) continue;
        const from = m.from.map(f => n(s.show.from[f])), to = m.to.map(t => n(s.show.to[t]));
        // 6 → 2 and 4, 34 → 30 and 4: the parts make the number.
        if (u.trick !== "times11" && from.length === 1 && to.length > 1) assert.equal(to.reduce((a, b) => a + b), from[0], `unit ${u.id} step ${i + 1}: ${m.say}`);
      }
    });
  }
});

test("step pictures only use known letters, and moving dots have somewhere to come from", async () => {
  const { stepPicture } = await import(path.join(__dirname, "..", "public", "js", "math-step-pictures.js"));
  const rng = seeded(5);
  for (const u of content.units) {
    const t = math.TRICKS[u.trick];
    for (let i = 0; i < 100; i++) {
      const [a, b] = t.gen(rng);
      const p = math.problem(u, a, b);
      p.steps.forEach((s, line) => {
        for (const off of [0, 1, -1]) {
          const given = Object.fromEntries(s.line.filter(x => x.box != null).map(x => [x.name, { value: Math.max(0, x.box + off), ok: off === 0 }]));
          const pic = stepPicture(p.trick, p.vars, line, given);
          const all = letters(pic, `${u.trick} ${p.n} step ${line + 1}`);
          if (pic.kind === "frames") {
            const arrive = (all.match(/"cells":"[^"]*"/g) || []).join("").replace(/[^pk]/g, "").length;
            const leave = (all.match(/"cells":"[^"]*"/g) || []).join("").replace(/[^g]/g, "").length;
            assert.equal(arrive, leave, `${u.trick} ${p.n}: every moving dot flies from a spot it left`);
          }
        }
      });
    }
  }
});

test("step numbers keep their names, so the screen can color them and show where they came from", async () => {
  const { NUMBER_COLORS } = await import(path.join(__dirname, "..", "public", "js", "math-step-pictures.js"));
  const rng = seeded(9);
  for (const u of content.units) {
    const t = math.TRICKS[u.trick];
    const [a, b] = t.gen(rng);
    const p = math.problem(u, a, b);
    for (const name of Object.keys(NUMBER_COLORS[u.trick] || {})) assert.ok(name in p.vars, `${u.trick}: color for unknown number ${name}`);
    assert.ok(Object.values(NUMBER_COLORS[u.trick] || {}).every(c => c === "p" || c === "k"), `${u.trick}: colors are p or k`);
    for (const s of p.steps) for (const x of s.line) if (x.v) assert.equal(x.t, String(p.vars[x.v]), `${u.trick}: {${x.v}}`);
  }
  // 8 + 6: "= [ten] + {rest}" — rest is a box on step 1, so step 2 gets it from there.
  const m = math.problem(content.units[0], 8, 6);
  assert.deepEqual(m.steps[1].line, [{ t: "= " }, { box: 10, name: "ten" }, { t: " + " }, { t: "4", v: "rest" }]);
});
