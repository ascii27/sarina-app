// The API end to end: starts server.js on a spare port with a throwaway history file.
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sarina-test-"));
const HISTORY_FILE = path.join(dir, "history.jsonl");
const PORT = 20000 + Math.floor(Math.random() * 20000);
const base = `http://127.0.0.1:${PORT}`;
let server;

test.before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", HISTORY_FILE }, stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${base}/healthz`)).ok) return; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("server did not start");
});
test.after(() => { server.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

const get = async url => (await fetch(base + url)).json();
const post = async (url, body) => {
  const r = await fetch(base + url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const answer = (body) => post("/api/answers", { game: "math", session: "t1", label: "test", ...body });

test("math answers: stars, tries and the row in history", async () => {
  let r = await answer({ unit: 3, mode: "speedy", n: "47+9", chosen: "56", ms: 1500, hint: false });
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.ok, r.body.stars, r.body.fast, r.body.try, r.body.balance], [true, 2, true, 1, 2]);

  r = await answer({ unit: 3, mode: "speedy", n: "38+19", chosen: "57", ms: 9000 });
  assert.deepEqual([r.body.ok, r.body.stars, r.body.fast], [true, 1, false], "slow: 1 star");

  r = await answer({ unit: 3, mode: "speedy", n: "21+8", chosen: "30", ms: 1000 });
  assert.deepEqual([r.body.ok, r.body.stars], [false, 0]);
  r = await answer({ unit: 3, mode: "speedy", n: "21+8", chosen: "29", ms: 2000 });
  assert.deepEqual([r.body.ok, r.body.stars, r.body.try], [true, 1, 2], "second try: 1 star");

  r = await answer({ unit: 3, mode: "try", n: "50+9", chosen: "59", ms: 1000, hint: false });
  assert.equal(r.body.stars, 1, "try it always counts as a hint");

  r = await answer({ unit: 3, mode: "speedy", n: "47-9", chosen: "38" });
  assert.equal(r.status, 400);

  const rows = fs.readFileSync(HISTORY_FILE, "utf8").trim().split("\n").map(l => JSON.parse(l));
  assert.equal(rows.length, 5);
  assert.deepEqual(
    { game: rows[0].game, n: rows[0].n, unit: rows[0].unit, mode: rows[0].mode, chosen: rows[0].chosen, ms: rows[0].ms, hint: rows[0].hint, fast: rows[0].fast },
    { game: "math", n: "47+9", unit: 3, mode: "speedy", chosen: 56, ms: 1500, hint: false, fast: true });
  assert.equal(rows[4].hint, true);
});

test("rounds, warm-up, lesson seen and the meadow", async () => {
  const round = await get("/api/math/round/3/speedy");
  assert.equal(round.length, 10);
  assert.ok(round.some(p => p.n === "38+19"), "the slow one comes back");
  assert.ok(round.some(p => p.n === "21+8"), "the missed one comes back");
  assert.equal((await get("/api/math/round/1/try")).length, 8);
  assert.equal((await fetch(`${base}/api/math/round/99/try`)).status, 404);
  assert.equal((await get("/api/math/warmup")).length, 6);

  assert.equal((await post("/api/math/seen", { unit: 2 })).status, 201);
  assert.equal((await post("/api/math/seen", { unit: 99 })).status, 400);
  const meadow = await get("/api/math?tz=-540");
  assert.equal(meadow.units.find(u => u.id === 2).seen, true);
  assert.equal(meadow.warmupDoneToday, false);
  assert.equal((await get("/api/me")).stars, 5);
  const content = await get("/api/content/math");
  assert.ok(content.units.length >= 4);
});

test("kanji answers still work", async () => {
  const r = await post("/api/answers", { session: "k1", label: "Level 1", n: 1, chosen: "県" });
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.ok, r.body.stars], [true, 2]);
});

test("story time: locked stories, answers, the finish bonus and word match", async () => {
  const before = (await get("/api/me")).stars;
  let cottage = await get("/api/story");
  assert.deepEqual(cottage.stories.map(s => s.unlocked), [true, false, false, false, false, false, false, false]);
  assert.equal((await fetch(`${base}/api/story/2`)).status, 403);
  assert.equal((await fetch(`${base}/api/story/99`)).status, 404);
  assert.equal((await fetch(`${base}/api/words/round`)).status, 404, "no words before a story is read");
  const s1 = await get("/api/story/1");
  assert.equal(s1.questions.length, 3);
  assert.equal(s1.questions[0].answer, undefined);

  const say = body => post("/api/answers", { game: "story", session: "st1", label: s1.title, ...body });
  let r = await say({ n: "1-1", chosen: 0 });
  assert.deepEqual([r.status, r.body.ok, r.body.stars, r.body.para, r.body.quote], [201, false, 0, 0, undefined]);
  r = await say({ n: "1-1", chosen: 1 });
  assert.deepEqual([r.body.ok, r.body.stars, r.body.try, r.body.quote], [true, 1, 2, "The purple stripe was missing!"]);
  r = await say({ n: "1-2", chosen: 0 });
  assert.deepEqual([r.body.ok, r.body.stars, r.body.finished], [true, 2, null]);
  r = await say({ n: "1-3", chosen: 0 });
  r = await say({ n: "1-3", chosen: 1 });
  assert.deepEqual([r.body.ok, r.body.answer], [false, 2], "after two misses the answer is shown");
  assert.deepEqual(r.body.finished, { bonus: 3, opened: { id: 2, title: "Lulu's Lost Wand" } });
  assert.equal(r.body.balance, before + 1 + 2 + 3);
  assert.equal((await get("/api/me")).stars, before + 6);
  assert.equal((await say({ n: "1-9", chosen: 0 })).status, 400);

  cottage = await get("/api/story");
  assert.deepEqual(cottage.stories.slice(0, 3).map(s => [s.unlocked, s.finished]), [[true, true], [true, false], [false, false]]);
  assert.equal((await fetch(`${base}/api/story/2`)).status, 200);

  const round = await get("/api/words/round");
  assert.equal(round.match.words.length, 5);
  const word = post("/api/answers", { game: "words", session: "w1", label: "Word match", mode: "match", n: "whole", chosen: "a small area of something" });
  r = await word;
  assert.deepEqual([r.status, r.body.ok, r.body.stars], [201, false, 0]);
  r = await post("/api/answers", { game: "words", session: "w1", label: "Word match", mode: "match", n: "whole", chosen: "with no part missing" });
  assert.deepEqual([r.body.ok, r.body.stars], [true, 1]);
  r = await post("/api/answers", { game: "words", session: "w2", label: "Word match", mode: "gap", n: "whole", chosen: "whole" });
  assert.deepEqual([r.body.ok, r.body.stars, r.body.answer], [true, 2, "whole"]);
  r = await post("/api/answers", { game: "words", session: "w2", mode: "gap", n: "gust", chosen: "gust" });
  assert.equal(r.status, 400, "a word from a story she hasn't read");
});

test("spelling bee: lists, rounds, answers, the perfect-test bonus and missed words", async () => {
  const menu = await get("/api/spelling");
  assert.equal(menu.lists.filter(l => l.grade === 2 && l.unlocked).length, 10);
  assert.ok(menu.lists.filter(l => l.grade === 3).every(l => !l.unlocked));
  assert.ok(menu.lists.find(l => l.id === "s1").unlocked, "story 1 was finished above");
  assert.equal(menu.voice, "af_heart");
  assert.equal((await fetch(`${base}/api/spelling/list/11`)).status, 403);
  assert.equal((await fetch(`${base}/api/spelling/list/99`)).status, 404);
  assert.equal((await fetch(`${base}/api/spelling/round/missed/practice`)).status, 404, "nothing missed yet");
  const list = await get("/api/spelling/list/1");
  assert.equal(list.words.length, 10);

  const before = (await get("/api/me")).stars;
  const spell = body => post("/api/answers", { game: "spelling", label: "Short a", list: "1", ...body });
  const practice = await get("/api/spelling/round/1/practice");
  assert.equal(practice.items.length, 10);
  assert.ok(practice.items[0].tiles.length > practice.items[0].n.length);
  let r = await spell({ session: "sp1", mode: "practice", n: "bag", chosen: "bga" });
  assert.deepEqual([r.status, r.body.ok, r.body.stars, r.body.right], [201, false, 0, [true, false, false]]);
  r = await spell({ session: "sp1", mode: "practice", n: "bag", chosen: "bgg" });
  assert.equal(r.body.show, "bag");
  r = await spell({ session: "sp1", mode: "practice", n: "bag", chosen: "bag" });
  assert.deepEqual([r.body.ok, r.body.stars, r.body.try], [true, 1, 3]);
  r = await spell({ session: "sp1", mode: "practice", n: "cap", chosen: "cap", hint: true });
  assert.equal(r.body.stars, 1, "the first-letter hint");
  assert.equal((await spell({ session: "sp1", mode: "practice", n: "bag", chosen: "b4g" })).status, 400);

  // A test with one miss, then a perfect test.
  const test1 = await get("/api/spelling/round/1/test");
  assert.equal(test1.items[0].tiles, undefined);
  for (const [i, item] of test1.items.entries()) {
    r = await spell({ session: "t1", mode: "test", n: item.n, chosen: i === 0 ? item.n + "e" : item.n });
    if (i === 0) assert.deepEqual([r.body.ok, r.body.answer], [false, item.n]);
  }
  assert.equal(r.body.perfect, null);
  const missedWord = test1.items[0].n;
  const missed = await get("/api/spelling/round/missed/practice");
  assert.deepEqual(missed.items.map(i => i.n), [missedWord]);

  for (const item of test1.items) r = await spell({ session: "t2", mode: "test", n: item.n, chosen: item.n });
  assert.deepEqual(r.body.perfect, { bonus: 5, learnedNow: true, opened: null });
  r = await spell({ session: "t2", mode: "test", n: test1.items[0].n, chosen: test1.items[0].n });
  assert.deepEqual([r.body.stars, r.body.perfect], [0, null], "one try in a test");
  assert.equal((await get("/api/me")).stars, before + 1 + 1 + 9 * 2 + 10 * 2 + 5);
  const after = await get("/api/spelling");
  assert.equal(after.lists.find(l => l.id === "1").learned, true);
  assert.equal(after.missed, 0, "the perfect test cleared the missed word");

  assert.equal((await post("/api/voice/stats", { engine: "kokoro", loadMs: 5000, genMs: 2100 })).status, 201);
});
