// Kanji Garden rules over the questions and the history: flowers, missed kanji and the order of a round.
// They live on the server so a later React Native client can reuse them.
const { isAnswer, gameOf } = require("./progress");

// A flower blooms when a kanji is answered right on the first try this many times in a row.
const BLOOM_STREAK = 3;
// How many of a kanji's latest first tries count as "recent" when ordering a round.
const RECENT = 5;

// Only first tries count toward flowers and misses: a right second try still follows a miss.
// Rows from before the unicorn world have no `try` and were always first tries.
const isFirstTry = r => r.try == null || r.try === 1;

// Per question, from the whole history:
//   { streak, bloomed, lastOk, recentMisses, tries }
// `bloomed` stays true once the streak has reached BLOOM_STREAK, so a flower never wilts.
function status(rows) {
  const byN = new Map();
  for (const r of rows) {
    if (!isAnswer(r) || gameOf(r) !== "kanji" || !isFirstTry(r)) continue;
    const s = byN.get(r.n) ?? { streak: 0, bloomed: false, lastOk: null, recent: [], tries: 0 };
    s.tries++;
    s.streak = r.ok ? s.streak + 1 : 0;
    if (s.streak >= BLOOM_STREAK) s.bloomed = true;
    s.lastOk = Boolean(r.ok);
    s.recent.push(Boolean(r.ok));
    if (s.recent.length > RECENT) s.recent.shift();
    byN.set(r.n, s);
  }
  const out = new Map();
  for (const [n, s] of byN) {
    out.set(n, { streak: s.streak, bloomed: s.bloomed, lastOk: s.lastOk, tries: s.tries,
      recentMisses: s.recent.filter(ok => !ok).length });
  }
  return out;
}

const EMPTY = { streak: 0, bloomed: false, lastOk: null, tries: 0, recentMisses: 0 };
const statusOf = (st, n) => st.get(n) ?? EMPTY;

// Missed kanji: her latest first try at it was not right.
const isMissed = s => s.lastOk === false;

// The Kanji Garden: each level with its flowers, plus the missed kanji.
function garden(questions, rows) {
  const st = status(rows);
  const levels = [...new Set(questions.map(q => q.lv))].sort((a, b) => a - b).map(lv => {
    const qs = questions.filter(q => q.lv === lv);
    return {
      lv,
      count: qs.length,
      first: Math.min(...qs.map(q => q.n)),
      last: Math.max(...qs.map(q => q.n)),
      okurigana: qs.some(q => [...q.answer].length > 1),
      flowers: qs.map(q => ({ n: q.n, bloomed: statusOf(st, q.n).bloomed })),
    };
  });
  const missed = questions.filter(q => isMissed(statusOf(st, q.n))).map(q => q.n);
  const bloomed = questions.filter(q => statusOf(st, q.n).bloomed).length;
  return { levels, missed, bloomed, total: questions.length, bloomStreak: BLOOM_STREAK };
}

// A round: which questions, in what order. Missed kanji come back sooner: each question gets a
// random place, weighted so recent misses tend to come first (Efraimidis–Spirakis weighted shuffle).
//   kind: "level" (with lv), "missed" or "all"
function round(questions, rows, { kind, lv }, random = Math.random) {
  const st = status(rows);
  let pick;
  if (kind === "level") pick = questions.filter(q => q.lv === lv);
  else if (kind === "missed") pick = questions.filter(q => isMissed(statusOf(st, q.n)));
  else if (kind === "all") pick = questions;
  else return null;

  const weight = q => {
    const s = statusOf(st, q.n);
    return 1 + 3 * s.recentMisses + (s.bloomed ? 0 : 1);
  };
  return pick
    .map(q => ({ q, key: Math.pow(random(), 1 / weight(q)) }))
    .sort((a, b) => b.key - a.key)
    .map(({ q }) => q);
}

// What one more answer changes for this kanji: did a flower just bloom?
function bloomedNow(rowsBefore, row) {
  if (gameOf(row) !== "kanji" || !isFirstTry(row) || !row.ok) return false;
  const before = statusOf(status(rowsBefore), row.n);
  return !before.bloomed && before.streak + 1 >= BLOOM_STREAK;
}

module.exports = { BLOOM_STREAK, status, garden, round, bloomedNow };
