// Spelling bee: the word lists in data/spelling.json and the rules in lib/spelling.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const content = require("../data/spelling.json");
const stories = require("../data/stories.json");
const sp = require("../lib/spelling");
const { starsForAnswer } = require("../lib/progress");

const seeded = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

test("20 lists of 10 words for grades 2 and 3, each word with a sentence it is in", () => {
  assert.equal(content.lists.length, 20);
  assert.deepEqual(content.lists.map(l => l.id), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(content.lists.filter(l => l.grade === 2).length, 10);
  assert.equal(content.lists.filter(l => l.grade === 3).length, 10);
  const all = content.lists.flatMap(l => l.words.map(w => w.word));
  assert.equal(new Set(all).size, all.length, "every word is in one list");
  for (const l of content.lists) {
    assert.equal(l.words.length, 10, l.title);
    assert.ok(l.title && l.pattern, l.id);
    for (const w of l.words) {
      assert.match(w.word, /^[a-z]+$/, w.word);
      assert.ok(new RegExp(`\\b${w.word}\\b`, "i").test(w.sentence), `"${w.word}" is in its sentence`);
      assert.match(w.sentence, /^[A-Z].*[.!?]$/, w.sentence);
      assert.ok(w.sentence.split(" ").length <= 10, `${w.sentence}: short enough to hear`);
      assert.equal(sp.gapOf(w.word, w.sentence).split("___").length, 2, w.word);
    }
  }
});

test("story words make a list for each story, and spell with letters only", () => {
  const lists = sp.allLists(content, stories).filter(l => l.grade === "story");
  assert.equal(lists.length, stories.stories.length);
  for (const l of lists) {
    assert.match(l.id, /^s\d+$/);
    for (const w of l.words) {
      assert.match(w.word, /^[a-z]+$/, w.word);
      assert.ok(!w.sentence.includes("___"), w.sentence);
      assert.ok(w.sentence.includes(w.word), w.sentence);
    }
  }
});

const bonus = (list, session = `p${list}`) => ({ type: "bonus", reason: "spelling", game: "spelling", list: String(list), session, stars: 5 });
const ans = (n, list, mode, ok, extra = {}) => ({ game: "spelling", n, list: String(list), mode, ok, try: 1, session: "s", ...extra });

test("grade 2 lists are open; grade 3 opens after 5 grade 2 lists are learned; story lists open with the story", () => {
  let open = sp.unlocked(content, stories, []);
  assert.ok(["1", "5", "10"].every(id => open.has(id)));
  assert.ok(!open.has("11") && !open.has("s1"));
  const four = [1, 2, 3, 4].map(id => bonus(id));
  assert.ok(!sp.unlocked(content, stories, four).has("11"));
  assert.ok(!sp.unlocked(content, stories, [...four, bonus(4, "again")]).has("11"), "the same list twice counts once");
  open = sp.unlocked(content, stories, [...four, bonus(7)]);
  assert.ok(open.has("11") && open.has("20"));
  open = sp.unlocked(content, stories, [{ type: "bonus", reason: "story", story: 2 }]);
  assert.ok(open.has("s2") && !open.has("s1"));
  const menu = sp.menu(content, stories, [...four, bonus(7)]);
  assert.equal(menu.learnedGrade2, 5);
  assert.deepEqual(menu.lists.filter(l => l.learned).map(l => l.id), ["1", "2", "3", "4", "7"]);
});

test("missed test words come back in practice until she spells them on the first try", () => {
  const rows = [ans("cake", 4, "test", false), ans("game", 4, "test", false), ans("bag", 1, "test", true)];
  assert.deepEqual([...sp.toPractise(rows)], [["cake", "4"], ["game", "4"]]);
  const later = [...rows, ans("cake", 4, "practice", false), ans("cake", 4, "practice", true, { try: 2 }), ans("game", 4, "practice", true)];
  assert.deepEqual([...sp.toPractise(later).keys()], ["cake"], "a second try doesn't clear it");
  assert.deepEqual([...sp.toPractise([...rows, ans("cake", 4, "test", true)]).keys()], ["game"]);

  const practice = sp.round(content, stories, rows, "4", "practice", seeded(3));
  assert.deepEqual(practice.items.slice(0, 2).map(i => i.n).sort(), ["cake", "game"], "missed words come first");
  const missed = sp.round(content, stories, rows, "missed", "practice", seeded(3));
  assert.deepEqual(missed.items.map(i => [i.n, i.list]).sort(), [["cake", "4"], ["game", "4"]]);
  assert.equal(sp.round(content, stories, [], "missed", "practice").error, 404);
  assert.equal(sp.round(content, stories, rows, "missed", "test").error, 404);
  assert.equal(sp.menu(content, stories, rows).missed, 2);
});

test("a round: practice has tiles (the letters plus 3 extras), a test has none", () => {
  const p = sp.round(content, stories, [], "1", "practice", seeded(5));
  assert.equal(p.items.length, 10);
  for (const item of p.items) {
    assert.equal(item.tiles.length, item.n.length + 3);
    assert.deepEqual(item.tiles.slice().sort().filter(c => item.n.includes(c)).length >= item.n.length, true);
    const extras = item.tiles.slice();
    for (const c of item.n) extras.splice(extras.indexOf(c), 1);
    assert.equal(extras.length, 3);
    assert.ok(extras.every(c => !item.n.includes(c)), `${item.n}: extras are other letters`);
    assert.ok(item.gap.includes("___") && !new RegExp(`\\b${item.n}\\b`).test(item.gap), item.gap);
    assert.ok(item.say.startsWith(`${item.n}. `), item.say);
  }
  const t = sp.round(content, stories, [], "1", "test", seeded(5));
  assert.ok(t.items.every(i => i.tiles === undefined));
  assert.equal(sp.round(content, stories, [], "11", "test").error, 403);
  assert.equal(sp.round(content, stories, [], "99", "test").error, 404);
});

test("checking: right-place letters, the word shown after 2 misses, the answer after 3, one try in a test", () => {
  const c = body => sp.check(content, stories, [], { list: "4", mode: "practice", n: "cake", ...body });
  let r = c({ chosen: "kace" });
  assert.equal(r.ok, false);
  assert.deepEqual(r.reply(1), { right: [false, true, false, true] });
  assert.deepEqual(r.reply(2), { right: [false, true, false, true], show: "cake", showMs: 3000 });
  assert.deepEqual(r.reply(3), { right: [false, true, false, true], answer: "cake" });
  r = c({ chosen: "CAKE" });
  assert.deepEqual([r.ok, r.chosen, r.starTries], [true, "cake", 3]);
  assert.deepEqual(c({ chosen: "cak" }).reply(1), { right: [true, true, true, false] });

  r = sp.check(content, stories, [], { list: "4", mode: "test", n: "cake", chosen: "caek" });
  assert.deepEqual(r.reply(1), { right: [true, true, false, false], answer: "cake" });
  assert.equal(r.starTries, 1);

  assert.equal(c({ chosen: "ca ke" }).error, "bad spelling");
  assert.equal(c({ chosen: 5 }).error, "bad spelling");
  assert.equal(c({ n: "bag", chosen: "bag" }).error, "unknown word", "the word must be in that list");
  assert.equal(c({ mode: "speedy", chosen: "cake" }).error, "unknown mode");
  assert.equal(sp.check(content, stories, [], { list: "11", mode: "practice", n: "hopping", chosen: "hopping" }).error, "list is locked");
});

test("stars: 2 on the first try, 1 later, none after the tries (a test has one)", () => {
  assert.equal(starsForAnswer({ ok: true, attempt: 1, hint: false, starTries: 3 }), 2);
  assert.equal(starsForAnswer({ ok: true, attempt: 1, hint: true, starTries: 3 }), 1, "the first-letter hint");
  assert.equal(starsForAnswer({ ok: true, attempt: 3, hint: false, starTries: 3 }), 1);
  assert.equal(starsForAnswer({ ok: true, attempt: 2, hint: false, starTries: 1 }), 0);
});

test("a perfect test: 5 bonus stars once per test, learns the list, and the fifth grade 2 list opens grade 3", () => {
  const words = content.lists[0].words.map(w => w.word);
  const t = (n, ok) => ({ ...ans(n, 1, "test", ok), session: "T", t: "x" });
  const rows = words.slice(0, 9).map(n => t(n, true));
  assert.equal(sp.perfectNow(content, stories, rows.slice(0, 8), rows[8]), null, "not done yet");
  const p = sp.perfectNow(content, stories, rows, t(words[9], true));
  assert.deepEqual(p.row, { t: "x", type: "bonus", reason: "spelling", game: "spelling", list: "1", session: "T", stars: 5 });
  assert.deepEqual([p.learnedNow, p.opened], [true, null]);
  assert.equal(sp.perfectNow(content, stories, [...rows, p.row], t(words[9], true)), null, "once per test");
  assert.equal(sp.perfectNow(content, stories, [...rows.slice(1), t(words[0], false)], t(words[9], true)), null, "one miss");
  assert.equal(sp.perfectNow(content, stories, rows, { ...t(words[9], true), mode: "practice" }), null);

  const four = [2, 3, 4, 5].map(id => bonus(id));
  const fifth = sp.perfectNow(content, stories, [...four, ...rows], t(words[9], true));
  assert.equal(fifth.opened, "grade3");
  const again = sp.perfectNow(content, stories, [...four, bonus(1), ...rows], t(words[9], true));
  assert.deepEqual([again.learnedNow, again.opened], [false, null]);
});

test("tiles: the word's letters and extras that look like them", () => {
  const tiles = sp.tilesFor("bed", 3, seeded(9));
  assert.equal(tiles.length, 6);
  assert.deepEqual(["b", "e", "d"].every(c => tiles.includes(c)), true);
  assert.equal(sp.tilesFor("butterfly", 3, seeded(2)).length, 12);
});
