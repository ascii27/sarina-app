// Talks to the server. All rules (right or wrong, stars, balance) live there.

async function getJSON(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}

// Her profile: star balance, owned treats, outfit, unicorn name.
export const getMe = () => getJSON("/api/me");

// A content file from data/, such as "eva".
export const getContent = name => getJSON(`/api/content/${name}`);

// Kanji Garden: levels with flowers, and missed kanji.
export const getKanjiGarden = () => getJSON("/api/kanji");

// The questions for one round, in the order the server picked: a level number, "missed" or "all".
export const getKanjiRound = which => getJSON(`/api/kanji/round/${which}`);

// Sends one answer. The server decides whether it is right and how many stars it earns.
// Returns { ok, stars, balance, try, bloomed }.
export async function postAnswer(body) {
  const r = await fetch("/api/answers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`/api/answers ${r.status}`);
  return r.json();
}
