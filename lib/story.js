// Story Cottage rules over data/stories.json and the history: which stories are open, checking story
// questions and word answers, the finish bonus, and the words for a Word match round.
// They live on the server so a later React Native client can reuse them.
//
// History rows (see lib/progress.js):
//   story answer  { game: "story", n: "<story>-<question>", chosen: <choice index>, story, ... }
//   words answer  { game: "words", n: "<word>", chosen: <meaning or word>, mode: "match" | "gap", ... }
//   finish bonus  { type: "bonus", reason: "story", game: "story", story, session, stars }
const { isAnswer, gameOf } = require("./progress");

const byId = (content, id) => content.stories.find(s => s.id === id);
const sorted = content => content.stories.slice().sort((a, b) => a.id - b.id);

// Every vocabulary word, keyed by the word: { word, meaning, gap, wrong, story }.
function allWords(content) {
  const words = new Map();
  for (const s of content.stories) for (const w of s.words) words.set(w.word, { ...w, story: s.id });
  return words;
}

// Stories she has finished (answered all three questions in one sitting), from the bonus rows.
function finished(rows) {
  const done = new Set();
  for (const r of rows) if (r.type === "bonus" && r.reason === "story") done.add(r.story);
  return done;
}

// The first story is always open; each finished story opens the next one.
function unlocked(content, rows) {
  const done = finished(rows);
  const open = new Set();
  sorted(content).forEach((s, i, list) => {
    if (i === 0 || done.has(list[i - 1].id) || done.has(s.id)) open.add(s.id);
  });
  return open;
}

// Story Cottage: each story with whether it is open and finished, and how many words she has read.
function cottage(content, rows) {
  const done = finished(rows);
  const open = unlocked(content, rows);
  const read = wordsRead(content, rows);
  return {
    stories: sorted(content).map(s => ({
      id: s.id, title: s.title, picture: s.picture,
      unlocked: open.has(s.id), finished: done.has(s.id),
    })),
    finished: done.size,
    words: read.length,
    finishBonus: content.rounds.finishBonus,
  };
}

// A story as the app gets it: no answers, quotes or fill-the-gap sentences.
function publicStory(story) {
  return {
    id: story.id, title: story.title, picture: story.picture, paragraphs: story.paragraphs,
    words: story.words.map(w => ({ word: w.word, meaning: w.meaning })),
    questions: story.questions.map((q, i) => ({ n: `${story.id}-${i + 1}`, q: q.q, choices: q.choices })),
  };
}

const parseN = n => {
  const m = typeof n === "string" && n.match(/^(\d+)-(\d+)$/);
  return m ? { story: Number(m[1]), q: Number(m[2]) - 1 } : null;
};

// Checks a story question. `n` is "<story>-<question>" (question from 1), `chosen` the choice index.
// `reply(attempt)` says what the app shows: the sentence that proves a right answer, the paragraph to
// re-read after a first miss, and after a second miss the answer and its sentence.
function checkStory(content, rows, { n, chosen }) {
  const key = parseN(n);
  const story = key && byId(content, key.story);
  const q = story?.questions[key.q];
  if (!q) return { error: "unknown question" };
  if (!unlocked(content, rows).has(story.id)) return { error: "story is locked" };
  if (!Number.isInteger(chosen) || chosen < 0 || chosen >= q.choices.length) return { error: "unknown choice" };
  const ok = chosen === q.answer;
  return {
    ok, extra: { story: story.id },
    reply: attempt => ok ? { quote: q.quote, para: q.para }
      : attempt >= content.rounds.starTries ? { answer: q.answer, quote: q.quote, para: q.para }
      : { para: q.para },
  };
}

// Is a question done in this session: answered right, or missed as many times as there are star tries
// (then the app shows the answer)?
function questionsDone(content, rows, session, storyId) {
  const story = byId(content, storyId);
  const tries = new Map(), right = new Set();
  for (const r of rows) {
    if (!isAnswer(r) || gameOf(r) !== "story" || r.session !== session || r.story !== storyId) continue;
    tries.set(r.n, (tries.get(r.n) || 0) + 1);
    if (r.ok) right.add(r.n);
  }
  return story.questions.every((_, i) => {
    const n = `${storyId}-${i + 1}`;
    return right.has(n) || (tries.get(n) || 0) >= content.rounds.starTries;
  });
}

// After one more story answer: did it finish the story in this session? Then it earns the bonus once
// per sitting. Returns the bonus row to write, or null.
function finishNow(content, rowsBefore, row) {
  if (gameOf(row) !== "story") return null;
  const already = rowsBefore.some(r => r.type === "bonus" && r.reason === "story" &&
    r.session === row.session && r.story === row.story);
  if (already || !questionsDone(content, [...rowsBefore, row], row.session, row.story)) return null;
  return { t: row.t, type: "bonus", reason: "story", game: "story", story: row.story, session: row.session,
    stars: content.rounds.finishBonus };
}

// The story opened by finishing this one, if it was locked before.
function opensNext(content, rowsBefore, storyId) {
  const list = sorted(content);
  const next = list[list.findIndex(s => s.id === storyId) + 1];
  if (!next || unlocked(content, rowsBefore).has(next.id)) return null;
  return { id: next.id, title: next.title };
}

// Words from the stories she has finished, in story order.
function wordsRead(content, rows) {
  const done = finished(rows);
  return sorted(content).filter(s => done.has(s.id)).flatMap(s => s.words.map(w => ({ ...w, story: s.id })));
}

// Per word, how her latest first try went (match and fill-the-gap together): missed words come back sooner.
function wordMisses(rows) {
  const last = new Map();
  for (const r of rows) {
    if (!isAnswer(r) || gameOf(r) !== "words" || r.try !== 1) continue;
    last.set(r.n, Boolean(r.ok));
  }
  return last;
}

const shuffle = (list, random) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// A Word match round from the words she has read: up to 6 words to match to their meanings, then up to
// 4 "fill the gap" sentences with 3 choices. Words she missed last time and words she hasn't tried
// come first. Returns null before she has finished a story.
function wordRound(content, rows, random = Math.random) {
  const read = wordsRead(content, rows);
  if (!read.length) return null;
  const last = wordMisses(rows);
  const rank = w => last.get(w.word) === false ? 0 : last.has(w.word) ? 2 : 1;
  const order = shuffle(read, random).sort((a, b) => rank(a) - rank(b));
  const pairs = order.slice(0, content.rounds.matchPairs);
  // Gap sentences: words not in the match first, so each word shows up once when she has enough.
  const rest = order.slice(pairs.length);
  const gapWords = [...rest, ...pairs].slice(0, content.rounds.gapSentences);
  return {
    match: {
      words: pairs.map(w => w.word),
      meanings: shuffle(pairs.map(w => w.meaning), random),
    },
    gap: gapWords.map(w => ({ n: w.word, sentence: w.gap, choices: shuffle([w.word, ...w.wrong], random) })),
  };
}

// Checks a Word match answer. mode "match": `n` is the word and `chosen` the meaning she paired with it.
// mode "gap": `n` is the missing word and `chosen` the word she picked.
function checkWords(content, rows, { n, chosen, mode }) {
  const words = allWords(content);
  const w = typeof n === "string" && words.get(n);
  if (!w) return { error: "unknown word" };
  if (!wordsRead(content, rows).some(r => r.word === n)) return { error: "word not read yet" };
  if (mode === "match") {
    if (![...words.values()].some(x => x.meaning === chosen)) return { error: "unknown choice" };
    return { ok: chosen === w.meaning, extra: { mode } };
  }
  if (mode === "gap") {
    if (chosen !== w.word && !w.wrong.includes(chosen)) return { error: "unknown choice" };
    const ok = chosen === w.word;
    return { ok, extra: { mode },
      reply: attempt => ok || attempt >= content.rounds.starTries ? { answer: w.word } : {} };
  }
  return { error: "unknown mode" };
}

module.exports = {
  allWords, finished, unlocked, cottage, publicStory, checkStory, finishNow, opensNext,
  wordsRead, wordRound, checkWords,
};
