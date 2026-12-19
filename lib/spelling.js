// Spelling bee rules over data/spelling.json, the story words in data/stories.json and the history:
// which word lists are open and learned, the words that come back, the letter tiles, checking a
// spelling and the perfect-test bonus. They live on the server so a later React Native client can
// reuse them.
//
// Lists: the grade 2 and grade 3 lists in data/spelling.json (ids "1" to "20"), and one list per
// finished story made from its story words (ids "s1", "s2", ...). List ids are strings everywhere.
//
// History rows (see lib/progress.js):
//   spelling answer  { game: "spelling", n: "<word>", chosen: "<her spelling>", list, mode: "practice" | "test", ... }
//   perfect test     { type: "bonus", reason: "spelling", game: "spelling", list, session, stars }
// A list is learned once she has a perfect test on it (a bonus row).
const { isAnswer, gameOf } = require("./progress");
const storyRules = require("./story");

const MODES = ["practice", "test"];
const MAX_LETTERS = 20;

// Every list, as the rules see it: { id, grade (2, 3 or "story"), title, pattern, story?, words: [{ word, sentence }] }.
function allLists(content, stories) {
  const core = content.lists.map(l => ({ ...l, id: String(l.id) }));
  const fromStories = stories.stories.slice().sort((a, b) => a.id - b.id).map(s => ({
    id: `s${s.id}`, grade: "story", story: s.id, title: s.title, pattern: "Words from the story",
    words: s.words.map(w => ({ word: w.word, sentence: w.gap.replace("___", w.word) })),
  }));
  return [...core, ...fromStories];
}

const listById = (content, stories, id) => allLists(content, stories).find(l => l.id === String(id));

// Lists with a perfect test.
function learned(rows) {
  const done = new Set();
  for (const r of rows) if (r.type === "bonus" && r.reason === "spelling") done.add(String(r.list));
  return done;
}

const grade2Learned = (content, done) => content.lists.filter(l => l.grade === 2 && done.has(String(l.id))).length;

// Grade 2 lists are always open. Grade 3 lists open once enough grade 2 lists are learned, and a
// story's list opens when she has finished the story.
function unlocked(content, stories, rows) {
  const done = learned(rows);
  const grade3 = grade2Learned(content, done) >= content.rounds.unlockGrade3;
  const read = storyRules.finished(rows);
  const open = new Set();
  for (const l of allLists(content, stories)) {
    if (l.grade === 2 || (l.grade === 3 && grade3) || (l.grade === "story" && read.has(l.story))) open.add(l.id);
  }
  return open;
}

const isSpelling = r => isAnswer(r) && gameOf(r) === "spelling";

// Words to practise: her latest test answer for the word was a miss, and she hasn't spelled it right
// on the first try in practice since. Returns Map word -> list id.
function toPractise(rows) {
  const words = new Map();
  for (const r of rows) {
    if (!isSpelling(r) || r.try !== 1) continue;
    if (r.mode === "test") { if (r.ok) words.delete(r.n); else words.set(r.n, String(r.list)); }
    else if (r.ok) words.delete(r.n);
  }
  return words;
}

// The Spelling bee menu: each list with whether it is open and learned, and how many of its words
// came back from a test.
function menu(content, stories, rows) {
  const done = learned(rows);
  const open = unlocked(content, stories, rows);
  const back = toPractise(rows);
  const lists = allLists(content, stories).map(l => ({
    id: l.id, grade: l.grade, title: l.title, pattern: l.pattern, count: l.words.length,
    unlocked: open.has(l.id), learned: done.has(l.id),
    missed: l.words.filter(w => back.has(w.word)).length,
    sample: l.words.slice(0, 3).map(w => w.word),
  }));
  return {
    lists,
    learnedGrade2: grade2Learned(content, done),
    unlockGrade3: content.rounds.unlockGrade3,
    missed: [...back.keys()].filter(w => open.has(back.get(w))).length,
    perfectBonus: content.rounds.perfectBonus,
    voice: content.voice,
  };
}

// The sentence with the word taken out, for the screen: "We ate ___ at the party."
const gapOf = (word, sentence) => sentence.replace(new RegExp(`\\b${word}\\b`, "i"), "___");
// What Eva says: the word, the sentence, then the word again.
const sayOf = (word, sentence) => `${word}. ${sentence} ${word}.`;

// One open list for its page: title, pattern and words.
function listView(content, stories, rows, id) {
  const l = listById(content, stories, id);
  if (!l) return { error: 404 };
  if (!unlocked(content, stories, rows).has(l.id)) return { error: 403 };
  const back = toPractise(rows);
  return {
    id: l.id, grade: l.grade, title: l.title, pattern: l.pattern, voice: content.voice,
    learned: learned(rows).has(l.id),
    words: l.words.map(w => ({ word: w.word, say: sayOf(w.word, w.sentence), missed: back.get(w.word) === l.id })),
  };
}

const shuffle = (list, random) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Letters that are easy to mix up, for the extra tiles.
const LOOK_ALIKE = { a: "eou", b: "dp", c: "ks", d: "bt", e: "ai", f: "v", g: "jq", h: "n", i: "ey", j: "g", k: "c",
  l: "i", m: "n", n: "m", o: "au", p: "bq", q: "p", r: "w", s: "cz", t: "d", u: "oa", v: "f", w: "r", x: "z", y: "i", z: "s" };

// The letter tiles for practice: the word's letters plus `extra` letters that are not in the word,
// mostly ones that look or sound like its letters. Shuffled.
function tilesFor(word, extra, random = Math.random) {
  const letters = [...word];
  const pool = shuffle([...new Set(letters.flatMap(c => [...(LOOK_ALIKE[c] || "")]))], random)
    .filter(c => !letters.includes(c));
  const rest = shuffle([..."abcdefghijklmnoprstuvwy"].filter(c => !letters.includes(c) && !pool.includes(c)), random);
  return shuffle([...letters, ...[...pool, ...rest].slice(0, extra)], random);
}

// The words for a round. `id` is a list id or "missed" (practice only: up to rounds.missedRound
// words that came back from tests, from open lists). In practice, words that came back come first.
// Returns { error } or { id, title, mode, voice, items: [{ n, list, gap, say, letters, tiles? }] }.
function round(content, stories, rows, id, mode, random = Math.random) {
  if (!MODES.includes(mode)) return { error: 404 };
  const back = toPractise(rows);
  const open = unlocked(content, stories, rows);
  let words, title;
  if (id === "missed") {
    if (mode !== "practice") return { error: 404 };
    const lists = allLists(content, stories);
    words = [...back].filter(([, list]) => open.has(list))
      .map(([word, list]) => ({ ...lists.find(l => l.id === list)?.words.find(w => w.word === word), list }))
      .filter(w => w.word);
    if (!words.length) return { error: 404 };
    words = shuffle(words, random).slice(0, content.rounds.missedRound);
    title = "Words to practise";
  } else {
    const l = listById(content, stories, id);
    if (!l) return { error: 404 };
    if (!open.has(l.id)) return { error: 403 };
    words = shuffle(l.words.map(w => ({ ...w, list: l.id })), random);
    if (mode === "practice") words.sort((a, b) => Number(back.get(b.word) === l.id) - Number(back.get(a.word) === l.id));
    title = l.title;
  }
  return {
    id: String(id), title, mode, voice: content.voice, showMs: content.rounds.showMs,
    items: words.map(w => ({
      n: w.word, list: w.list, gap: gapOf(w.word, w.sentence), say: sayOf(w.word, w.sentence), letters: w.word.length,
      ...(mode === "practice" ? { tiles: tilesFor(w.word, content.rounds.extraTiles, random) } : {}),
    })),
  };
}

// Checks a spelling. `n` is the word, `list` its list, `mode` practice or test, `chosen` her letters.
// The reply marks the letters in the right place. In practice, a second miss shows the word (she
// looks at it for a moment, then tries once more) and a third gives the answer; a test has one try.
function check(content, stories, rows, { n, chosen, list, mode }) {
  if (!MODES.includes(mode)) return { error: "unknown mode" };
  const l = listById(content, stories, list);
  const w = l && typeof n === "string" && l.words.find(x => x.word === n);
  if (!w) return { error: "unknown word" };
  if (!unlocked(content, stories, rows).has(l.id)) return { error: "list is locked" };
  if (typeof chosen !== "string" || !/^[a-z]+$/i.test(chosen) || chosen.length > MAX_LETTERS) return { error: "bad spelling" };
  const spelled = chosen.toLowerCase();
  const ok = spelled === w.word;
  const right = [...w.word].map((c, i) => spelled[i] === c);
  const tries = mode === "test" ? content.rounds.testTries : content.rounds.practiceTries;
  return {
    ok, chosen: spelled, extra: { list: l.id, mode }, starTries: tries,
    reply: attempt => ok ? { right }
      : attempt >= tries ? { right, answer: w.word }
      : attempt === tries - 1 ? { right, show: w.word, showMs: content.rounds.showMs }
      : { right },
  };
}

// After one more test answer: is it the last word of a perfect test (every word of the list right on
// the first try in this session)? Returns { row, learnedNow, opened } with the bonus row to write, or null.
function perfectNow(content, stories, rowsBefore, row) {
  if (gameOf(row) !== "spelling" || row.mode !== "test") return null;
  const l = listById(content, stories, row.list);
  if (!l) return null;
  const already = rowsBefore.some(r => r.type === "bonus" && r.reason === "spelling" &&
    r.session === row.session && String(r.list) === l.id);
  if (already) return null;
  const firstTries = new Map();
  for (const r of [...rowsBefore, row]) {
    if (isSpelling(r) && r.session === row.session && String(r.list) === l.id && r.mode === "test" && r.try === 1) firstTries.set(r.n, r.ok);
  }
  if (!l.words.every(w => firstTries.get(w.word) === true)) return null;
  const before = learned(rowsBefore);
  const bonus = { t: row.t, type: "bonus", reason: "spelling", game: "spelling", list: l.id, session: row.session,
    stars: content.rounds.perfectBonus };
  const after = new Set([...before, l.id]);
  const need = content.rounds.unlockGrade3;
  const opened = l.grade === 2 && grade2Learned(content, before) < need && grade2Learned(content, after) >= need ? "grade3" : null;
  return { row: bonus, learnedNow: !before.has(l.id), opened };
}

module.exports = { allLists, learned, unlocked, toPractise, menu, listView, round, tilesFor, check, perfectNow, gapOf, sayOf };
