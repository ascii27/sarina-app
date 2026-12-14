// Kanji quiz web service. No dependencies: just `node server.js`.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT) || 8000;
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_DIR = path.join(__dirname, "public");
const QUESTIONS_FILE = path.join(__dirname, "data", "questions.json");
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
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-cache" });
  res.end(body);
}
const sendJSON = (res, status, obj) => send(res, status, JSON.stringify(obj), TYPES[".json"]);

// Read the file on every request so edits to questions.json show up without a restart.
function loadQuestions() {
  return JSON.parse(fs.readFileSync(QUESTIONS_FILE, "utf8"));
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

// POST /api/answers  { session, label, n, chosen }  — correctness is decided here, not by the client.
async function recordAnswer(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return sendJSON(res, 400, { error: "bad json" }); }
  const { session, label, n, chosen } = body || {};
  if (typeof session !== "string" || !/^[\w-]{1,64}$/.test(session)) return sendJSON(res, 400, { error: "bad session" });
  const q = loadQuestions().find(x => x.n === n);
  if (!q) return sendJSON(res, 400, { error: "unknown question" });
  if (chosen !== q.answer && !q.wrong.includes(chosen)) return sendJSON(res, 400, { error: "unknown choice" });

  const row = {
    t: new Date().toISOString(),
    session,
    label: typeof label === "string" ? label.slice(0, 40) : "",
    n, lv: q.lv, chosen, ok: chosen === q.answer,
  };
  fs.appendFileSync(HISTORY_FILE, JSON.stringify(row) + "\n");
  sendJSON(res, 201, { ok: row.ok });
}

// GET /api/stats — per-question tallies and recent rounds.
function stats() {
  const rows = loadHistory();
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
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method Not Allowed");

    if (url.pathname === "/healthz") return send(res, 200, "ok");

    if (url.pathname === "/api/questions") {
      let qs = loadQuestions();
      const level = url.searchParams.get("level");
      if (level) qs = qs.filter(q => String(q.lv) === level);
      return sendJSON(res, 200, qs);
    }

    if (url.pathname === "/api/stats") return sendJSON(res, 200, stats());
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

server.listen(PORT, HOST, () => console.log(`Kanji quiz listening on http://${HOST}:${PORT} (history: ${HISTORY_FILE})`));

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
