// Story Cottage: the stories in data/stories.json and the rules in lib/story.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const content = require("../data/stories.json");
const story = require("../lib/story");
const { starsForAnswer } = require("../lib/progress");

const wordsIn = text => text.split(/\s+/).filter(Boolean).length;
const hasWord = (text, word) => new RegExp(`\\b${word}\\b`, "i").test(text);

test("8 stories of 120 to 200 words, 3 questions, up to 5 words each", () => {
  assert.equal(content.stories.length, 8);
  assert.deepEqual(content.stories.map(s => s.id), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const s of content.stories) {
    const text = s.paragraphs.join(" ");
    const n = wordsIn(text);
    assert.ok(n >= 120 && n <= 200, `${s.title}: ${n} words`);
    assert.equal(s.questions.length, 3, s.title);
    assert.ok(s.words.length >= 1 && s.words.length <= 5, s.title);
    for (const q of s.questions) {
      assert.equal(q.choices.length, 3, q.q);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 3, q.q);
      assert.equal(new Set(q.choices).size, 3, q.q);
      assert.ok(s.paragraphs[q.para]?.includes(q.quote), `${q.q}: the quote is in paragraph ${q.para}`);
    }
    for (const w of s.words) {
      assert.ok(hasWord(text, w.word), `${w.word} is in "${s.title}"`);
      assert.ok(w.meaning.length > 5, w.word);
      assert.equal(w.gap.split("___").length, 2, `${w.word}: one gap`);
      assert.equal(w.wrong.length, 2, w.word);
      assert.ok(!w.wrong.includes(w.word), w.word);
    }
  }
});

test("words are unique, and the right answers are spread over the three places", () => {
  const all = content.stories.flatMap(s => s.words.map(w => w.word));
  assert.equal(new Set(all).size, all.length);
  const meanings = content.stories.flatMap(s => s.words.map(w => w.meaning));
  assert.equal(new Set(meanings).size, meanings.length);
  const answers = content.stories.flatMap(s => s.questions.map(q => q.answer));
  for (const i of [0, 1, 2]) assert.ok(answers.filter(a => a === i).length >= 6, `answer ${i} is used`);
});

test("the characters: bunnies, unicorns, rainbows, a fairy and an elf", () => {
  const text = content.stories.flatMap(s => s.paragraphs).join(" ").toLowerCase();
  for (const c of ["bunny", "unicorn", "rainbow", "fairy", "elf"]) assert.ok(text.includes(c), c);
  const drawn = new Set(content.stories.flatMap(s => s.picture.items.map(i => i.draw)));
  for (const c of ["bunny", "unicorn", "fairy", "elf"]) assert.ok(drawn.has(c), `${c} is drawn`);
});

const answerRow = (n, ok, session = "s", extra = {}) => {
  const storyId = Number(n.split("-")[0]);
  return { t: "2026-12-18T10:00:00Z", session, game: "story", n, story: storyId, ok, try: 1, ...extra };
};

test("stories open one at a time", () => {
  assert.deepEqual([...story.unlocked(content, [])], [1]);
  const rows = [{ type: "bonus", reason: "story", story: 1, stars: 3 }];
  assert.deepEqual([...story.unlocked(content, rows)], [1, 2]);
  const c = story.cottage(content, rows);
  assert.deepEqual(c.stories.slice(0, 3).map(s => [s.unlocked, s.finished]), [[true, true], [true, false], [false, false]]);
  assert.equal(c.words, 5);
});

test("the public story has no answers", () => {
  const s = story.publicStory(content.stories[0]);
  const json = JSON.stringify(s);
  assert.ok(!json.includes("\"answer\"") && !json.includes("\"quote\"") && !json.includes("___"));
  assert.deepEqual(s.questions.map(q => q.n), ["1-1", "1-2", "1-3"]);
});

test("checking a story question: quote when right, paragraph after a miss, answer after two", () => {
  const right = story.checkStory(content, [], { n: "1-1", chosen: 1 });
  assert.equal(right.ok, true);
  assert.deepEqual(right.reply(1), { quote: "The purple stripe was missing!", para: 0 });
  const miss = story.checkStory(content, [], { n: "1-1", chosen: 0 });
  assert.equal(miss.ok, false);
  assert.deepEqual(miss.reply(1), { para: 0 });
  assert.deepEqual(miss.reply(2), { answer: 1, quote: "The purple stripe was missing!", para: 0 });
  assert.ok(story.checkStory(content, [], { n: "1-4", chosen: 0 }).error);
  assert.ok(story.checkStory(content, [], { n: "1-1", chosen: 3 }).error);
  assert.ok(story.checkStory(content, [], { n: "2-1", chosen: 0 }).error, "story 2 is locked");
});

test("stars: 2 on the first try, 1 on the second, none after", () => {
  assert.equal(starsForAnswer({ ok: true, attempt: 1, starTries: 2 }), 2);
  assert.equal(starsForAnswer({ ok: true, attempt: 2, starTries: 2 }), 1);
  assert.equal(starsForAnswer({ ok: true, attempt: 3, starTries: 2 }), 0);
  assert.equal(starsForAnswer({ ok: true, attempt: 3 }), 1, "other games are unchanged");
});

test("finishing a story: a bonus once per sitting, and the next story opens", () => {
  const rows = [answerRow("1-1", true), answerRow("1-2", false), answerRow("1-2", false, "s", { try: 2 })];
  assert.equal(story.finishNow(content, rows.slice(0, 2), rows[2]), null, "question 3 is not done");
  const last = answerRow("1-3", true);
  const bonus = story.finishNow(content, rows, last);
  assert.deepEqual([bonus.type, bonus.reason, bonus.story, bonus.stars, bonus.session], ["bonus", "story", 1, 3, "s"]);
  assert.deepEqual(story.opensNext(content, rows, 1), { id: 2, title: "Lulu's Lost Wand" });
  assert.equal(story.finishNow(content, [...rows, last, bonus], answerRow("1-3", true)), null, "only once");
  assert.equal(story.opensNext(content, [bonus], 1), null, "already open");
  const other = answerRow("1-3", true, "s2");
  assert.equal(story.finishNow(content, rows, other), null, "other sittings don't count");
});

test("word match: words come from finished stories", () => {
  assert.equal(story.wordRound(content, []), null);
  const one = [{ type: "bonus", reason: "story", story: 1 }];
  let round = story.wordRound(content, one);
  assert.equal(round.match.words.length, 5);
  assert.deepEqual(round.match.words.slice().sort(), ["patch", "searched", "shivering", "strange", "whole"]);
  assert.equal(round.match.meanings.length, 5);
  assert.equal(round.gap.length, 4);
  for (const g of round.gap) { assert.equal(g.choices.length, 3); assert.ok(g.choices.includes(g.n)); }

  const two = [...one, { type: "bonus", reason: "story", story: 2 }];
  const missed = { session: "w", game: "words", n: "gust", ok: false, try: 1 };
  round = story.wordRound(content, [...two, missed], () => 0.5);
  assert.equal(round.match.words.length, 6);
  assert.equal(round.match.words[0], "gust", "a missed word comes first");
  const gapWords = round.gap.map(g => g.n);
  assert.ok(gapWords.every(w => !round.match.words.includes(w)), "with 10 words, no word is in both parts");
});

test("checking word answers", () => {
  const rows = [{ type: "bonus", reason: "story", story: 1 }];
  assert.equal(story.checkWords(content, rows, { n: "strange", chosen: "not usual; different from what you expect", mode: "match" }).ok, true);
  assert.equal(story.checkWords(content, rows, { n: "strange", chosen: "with no part missing", mode: "match" }).ok, false);
  assert.ok(story.checkWords(content, rows, { n: "strange", chosen: "made up", mode: "match" }).error);
  assert.ok(story.checkWords(content, rows, { n: "gust", chosen: "feeling thankful", mode: "match" }).error, "not read yet");
  const gap = story.checkWords(content, rows, { n: "whole", chosen: "storm", mode: "gap" });
  assert.equal(gap.ok, false);
  assert.deepEqual(gap.reply(1), {});
  assert.deepEqual(gap.reply(2), { answer: "whole" });
  assert.equal(story.checkWords(content, rows, { n: "whole", chosen: "whole", mode: "gap" }).ok, true);
  assert.ok(story.checkWords(content, rows, { n: "whole", chosen: "tiny", mode: "gap" }).error);
});
