// Sarina App web service. No dependencies: just `node server.js`.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const progress = require("./lib/progress");
const kanji = require("./lib/kanji");
const math = require("./lib/math");
const story = require("./lib/story");
const spelling = require("./lib/spelling");

const PORT = Number(process.env.PORT) || 8000;
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const QUESTIONS_FILE = path.join(DATA_DIR, "questions.json");
const MATH_FILE = path.join(DATA_DIR, "math.json");
const STORIES_FILE = path.join(DATA_DIR, "stories.json");
const SPELLING_FILE = path.join(DATA_DIR, "spelling.json");
// Content files served by GET /api/content/:name. Add a name here when its game is built.
const CONTENT = new Set(["eva", "math"]);
// Answer history lives outside the app folder so deploys never overwrite it.
const HISTORY_FILE = process.env.HISTORY_FILE || path.join(__dirname, "var", "history.jsonl");
fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

// Cross-origin isolation (COOP + COEP) lets Eva's voice run on several threads (SharedArrayBuffer).
// Everything the app loads from other sites must then allow it: Google Fonts and jsDelivr send
// Cross-Origin-Resource-Policy, and Hugging Face answers with CORS.
const ISOLATION = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-cache", ...ISOLATION });
  res.end(body);
}
const sendJSON = (res, status, obj) => send(res, status, JSON.stringify(obj), TYPES[".json"]);

// Read the file on every request so edits to questions.json show up without a restart.
function loadQuestions() {
  return JSON.parse(fs.readFileSync(QUESTIONS_FILE, "utf8"));
}

function loadMath() {
  return JSON.parse(fs.readFileSync(MATH_FILE, "utf8"));
}

function loadStories() {
  return JSON.parse(fs.readFileSync(STORIES_FILE, "utf8"));
}

function loadSpelling() {
  return JSON.parse(fs.readFileSync(SPELLING_FILE, "utf8"));
}

function loadHistory() {
  let text;
  try { text = fs.readFileSync(HISTORY_FILE, "utf8"); } catch { return []; }
  const rows = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try { rows.push(JSON.parse(line)); } catch { /* skip a torn line */ }
  }
  return rows;
}

function readBody(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => {
      size += c.length;
      if (size > limit) { reject(new Error("too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

// Checkers decide whether an answer is right, one per game. Each returns { error } for a question or
// choice it doesn't know, or { ok, fast?, chosen?, extra, reply?, starTries? } where extra is added to
// the row and reply(attempt) to the response. They get the history too.
const CHECKERS = {
  kanji({ n, chosen }) {
    const q = loadQuestions().find(x => x.n === n);
    if (!q) return { error: "unknown question" };
    if (chosen !== q.answer && !q.wrong.includes(chosen)) return { error: "unknown choice" };
    return { ok: chosen === q.answer, extra: { lv: q.lv } };
  },
  math(body) {
    return math.check(loadMath(), body);
  },
  story(body, rows) {
    const content = loadStories();
    return { ...story.checkStory(content, rows, body), starTries: content.rounds.starTries };
  },
  words(body, rows) {
    const content = loadStories();
    return { ...story.checkWords(content, rows, body), starTries: content.rounds.starTries };
  },
  spelling(body, rows) {
    return spelling.check(loadSpelling(), loadStories(), rows, body);
  },
};

// POST /api/answers  { game?, session, label, n, chosen, ms?, hint?, unit?, mode? }
// The server decides whether it is right and how many stars it earns. `game` defaults to kanji,
// so the old kanji body still works. Math answers also send `unit` and `mode` (try, speedy, warmup).
async function recordAnswer(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return sendJSON(res, 400, { error: "bad json" }); }
  const { game = "kanji", session, label, n, ms: rawMs, hint, unit, mode, list } = body || {};
  if (typeof session !== "string" || !/^[\w-]{1,64}$/.test(session)) return sendJSON(res, 400, { error: "bad session" });
  const check = CHECKERS[game];
  if (!check) return sendJSON(res, 400, { error: "unknown game" });
  const ms = Number.isFinite(rawMs) && rawMs >= 0 ? Math.round(Math.min(rawMs, 3_600_000)) : null;
  const before = loadHistory();
  const result = check({ n, chosen: body?.chosen, ms, unit, mode, list }, before);
  if (result.error) return sendJSON(res, 400, { error: result.error });
  const chosen = result.chosen ?? body.chosen;

  const attempt = progress.priorTries(before, { session, game, n }) + 1;
  // "Try it" shows the steps, so it always counts as a hint.
  const usedHint = hint === true || result.hint === true;
  const row = {
    t: new Date().toISOString(),
    session,
    label: typeof label === "string" ? label.slice(0, 40) : "",
    game, n, ...result.extra, chosen, ok: result.ok,
    try: attempt,
    ms,
    hint: usedHint,
    stars: progress.starsForAnswer({ ok: result.ok, attempt, hint: usedHint, fast: result.fast, starTries: result.starTries }),
  };
  const bloomed = game === "kanji" && kanji.bloomedNow(before, row);
  const badge = game === "math" && math.badgeNow(loadMath(), before, row);
  // Finishing a story earns a bonus and may open the next story.
  let finished = null, perfect = null, bonus = null;
  if (game === "story") {
    bonus = story.finishNow(loadStories(), before, row);
    if (bonus) finished = { bonus: bonus.stars, opened: story.opensNext(loadStories(), before, row.story) };
  }
  // A perfect spelling test earns a bonus and learns the list (which may open the grade 3 lists).
  if (game === "spelling") {
    const p = spelling.perfectNow(loadSpelling(), loadStories(), before, row);
    if (p) { bonus = p.row; perfect = { bonus: bonus.stars, learnedNow: p.learnedNow, opened: p.opened }; }
  }
  fs.appendFileSync(HISTORY_FILE, JSON.stringify(row) + "\n" + (bonus ? JSON.stringify(bonus) + "\n" : ""));
  sendJSON(res, 201, { ok: row.ok, stars: row.stars,
    balance: progress.profile(before).stars + row.stars + (bonus ? bonus.stars : 0), try: attempt,
    bloomed, fast: result.fast ?? null, badge, ...(result.reply ? result.reply(attempt) : {}), finished, perfect });
}

// POST /api/math/seen  { unit }: she watched a trick's lesson to the end.
async function recordLesson(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return sendJSON(res, 400, { error: "bad json" }); }
  const unit = loadMath().units.find(u => u.id === body?.unit);
  if (!unit) return sendJSON(res, 400, { error: "unknown unit" });
  fs.appendFileSync(HISTORY_FILE, JSON.stringify({ t: new Date().toISOString(), type: "lesson", game: "math", unit: unit.id }) + "\n");
  sendJSON(res, 201, { ok: true });
}

// POST /api/voice/stats  { engine, loadMs?, genMs?, clips?, error?, isolated?, cores? }: how Eva's voice did on her
// device (Kokoro or the iPad's own voice, and how long it took). Only logged, never stored in history.
async function voiceStats(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req, 1024)); } catch { return sendJSON(res, 400, { error: "bad json" }); }
  const num = v => Number.isFinite(v) ? Math.round(v) : null;
  const clean = {
    engine: ["kokoro", "ipad"].includes(body?.engine) ? body.engine : "unknown",
    loadMs: num(body?.loadMs), genMs: num(body?.genMs), clips: num(body?.clips),
    error: typeof body?.error === "string" ? body.error.slice(0, 120) : null,
    isolated: typeof body?.isolated === "boolean" ? body.isolated : null, cores: num(body?.cores),
    ua: String(req.headers["user-agent"] || "").slice(0, 120),
  };
  console.log(`voice ${JSON.stringify(clean)}`);
  sendJSON(res, 201, { ok: true });
}

// Her time zone offset from the app (Date.getTimezoneOffset), for "today".
const tzOf = url => {
  const tz = Number(url.searchParams.get("tz"));
  return Number.isInteger(tz) && Math.abs(tz) <= 14 * 60 ? tz : 0;
};

// GET /api/stats — per-question kanji tallies and recent kanji rounds.
function stats() {
  const rows = loadHistory().filter(r => progress.isAnswer(r) && progress.gameOf(r) === "kanji");
  const questions = {};
  const sessions = new Map();
  for (const r of rows) {
    const q = questions[r.n] ??= { right: 0, wrong: 0, last: null, lastAt: null, wrongChoices: {} };
    if (r.ok) q.right++; else { q.wrong++; q.wrongChoices[r.chosen] = (q.wrongChoices[r.chosen] || 0) + 1; }
    q.last = r.ok; q.lastAt = r.t;

    const s = sessions.get(r.session) ?? { session: r.session, label: r.label, startedAt: r.t, endedAt: r.t, answered: 0, correct: 0, missed: [] };
    s.endedAt = r.t; s.answered++;
    if (r.ok) s.correct++; else s.missed.push(r.n);
    sessions.set(r.session, s);
  }
  for (const s of sessions.values()) s.missed.sort((a, b) => a - b);
  const recent = [...sessions.values()].sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, 30);
  return { questions, sessions: recent, totalAnswers: rows.length };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const started = Date.now();
  res.on("finish", () =>
    console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - started}ms`));

  try {
    if (url.pathname === "/api/answers" && req.method === "POST") return await recordAnswer(req, res);
    if (url.pathname === "/api/math/seen" && req.method === "POST") return await recordLesson(req, res);
    if (url.pathname === "/api/voice/stats" && req.method === "POST") return await voiceStats(req, res);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method Not Allowed");

    if (url.pathname === "/healthz") return send(res, 200, "ok");

    if (url.pathname === "/api/questions") {
      let qs = loadQuestions();
      const level = url.searchParams.get("level");
      if (level) qs = qs.filter(q => String(q.lv) === level);
      return sendJSON(res, 200, qs);
    }

    if (url.pathname === "/api/kanji") return sendJSON(res, 200, kanji.garden(loadQuestions(), loadHistory()));

    const kround = url.pathname.match(/^\/api\/kanji\/round\/(\d+|missed|all)$/);
    if (kround) {
      const spec = /^\d+$/.test(kround[1]) ? { kind: "level", lv: Number(kround[1]) } : { kind: kround[1] };
      const questions = kanji.round(loadQuestions(), loadHistory(), spec);
      if (spec.kind === "level" && !questions.length) return sendJSON(res, 404, { error: "unknown level" });
      return sendJSON(res, 200, questions);
    }

    if (url.pathname === "/api/story") return sendJSON(res, 200, story.cottage(loadStories(), loadHistory()));

    const storyPath = url.pathname.match(/^\/api\/story\/(\d+)$/);
    if (storyPath) {
      const content = loadStories();
      const s = content.stories.find(x => x.id === Number(storyPath[1]));
      if (!s) return sendJSON(res, 404, { error: "unknown story" });
      if (!story.unlocked(content, loadHistory()).has(s.id)) return sendJSON(res, 403, { error: "story is locked" });
      return sendJSON(res, 200, story.publicStory(s));
    }

    if (url.pathname === "/api/words/round") {
      const round = story.wordRound(loadStories(), loadHistory());
      if (!round) return sendJSON(res, 404, { error: "no words yet" });
      return sendJSON(res, 200, round);
    }

    if (url.pathname === "/api/spelling") return sendJSON(res, 200, spelling.menu(loadSpelling(), loadStories(), loadHistory()));

    const spellList = url.pathname.match(/^\/api\/spelling\/list\/(\d+|s\d+)$/);
    if (spellList) {
      const view = spelling.listView(loadSpelling(), loadStories(), loadHistory(), spellList[1]);
      if (view.error) return sendJSON(res, view.error, { error: view.error === 403 ? "list is locked" : "unknown list" });
      return sendJSON(res, 200, view);
    }

    const spellRound = url.pathname.match(/^\/api\/spelling\/round\/(\d+|s\d+|missed)\/(practice|test)$/);
    if (spellRound) {
      const r = spelling.round(loadSpelling(), loadStories(), loadHistory(), spellRound[1], spellRound[2]);
      if (r.error) return sendJSON(res, r.error, { error: r.error === 403 ? "list is locked" : "no words" });
      return sendJSON(res, 200, r);
    }

    if (url.pathname === "/api/math") return sendJSON(res, 200, math.meadow(loadMath(), loadHistory(), { tz: tzOf(url) }));

    if (url.pathname === "/api/math/warmup") return sendJSON(res, 200, math.warmupRound(loadMath(), loadHistory()));

    const mround = url.pathname.match(/^\/api\/math\/round\/(\d+)\/(try|speedy)$/);
    if (mround) {
      const problems = math.round(loadMath(), loadHistory(), Number(mround[1]), mround[2]);
      if (!problems) return sendJSON(res, 404, { error: "unknown unit" });
      return sendJSON(res, 200, problems);
    }

    // The old kanji quiz page now lives in the app.
    if (url.pathname === "/kanji.html") {
      res.writeHead(302, { Location: "/#/kanji/quiz" });
      return res.end();
    }

    if (url.pathname === "/api/stats") return sendJSON(res, 200, stats());

    if (url.pathname === "/api/me") return sendJSON(res, 200, progress.profile(loadHistory()));

    const content = url.pathname.match(/^\/api\/content\/([a-z]+)$/);
    if (content) {
      if (!CONTENT.has(content[1])) return sendJSON(res, 404, { error: "unknown content" });
      return send(res, 200, fs.readFileSync(path.join(DATA_DIR, `${content[1]}.json`)), TYPES[".json"]);
    }
  } catch (err) {
    console.error(`${url.pathname} failed:`, err.message);
    return sendJSON(res, 500, { error: "server error" });
  }

  // Static files from public/, never escaping that directory.
  const rel = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const file = path.resolve(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, "Forbidden");

  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, "Not Found");
    send(res, 200, data, TYPES[path.extname(file)] || "application/octet-stream");
  });
});

server.listen(PORT, HOST, () => console.log(`Sarina App listening on http://${HOST}:${PORT} (history: ${HISTORY_FILE})`));

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
