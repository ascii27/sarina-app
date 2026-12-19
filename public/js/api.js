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
// Returns { ok, stars, balance, try, bloomed, fast, badge }.
export async function postAnswer(body) {
  const r = await fetch("/api/answers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`/api/answers ${r.status}`);
  return r.json();
}

// Her day starts at her own midnight: the server needs her time zone for "today".
const tz = () => new Date().getTimezoneOffset();

// Math Meadow: each trick with how far she got, badges, and whether today's warm-up is done.
export const getMath = () => getJSON(`/api/math?tz=${tz()}`);

// The problems for one round of a trick, with their steps: mode is "try" or "speedy".
export const getMathRound = (unit, mode) => getJSON(`/api/math/round/${unit}/${mode}`);

// Today's warm-up: 6 problems mixed from the tricks she has learned.
export const getWarmup = () => getJSON("/api/math/warmup");

// She watched a trick's lesson to the end.
export async function postLessonSeen(unit) {
  const r = await fetch("/api/math/seen", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ unit }),
  });
  if (!r.ok) throw new Error(`/api/math/seen ${r.status}`);
}

// Story Cottage: each story with whether it is open and finished, and how many story words she has.
export const getStories = () => getJSON("/api/story");

// One open story: its picture, paragraphs, words and questions (the server keeps the answers).
export const getStory = id => getJSON(`/api/story/${id}`);

// A Word match round: { match: { words, meanings }, gap: [{ n, sentence, choices }] }.
export const getWordRound = () => getJSON("/api/words/round");

// Spelling bee: each word list with whether it is open and learned, and how many words came back.
export const getSpelling = () => getJSON("/api/spelling");

// One open word list: its title, pattern and words (with what Eva says for each).
export const getSpellingList = id => getJSON(`/api/spelling/list/${id}`);

// The words for a round: id is a list id or "missed", mode is "practice" or "test".
export const getSpellingRound = (id, mode) => getJSON(`/api/spelling/round/${id}/${mode}`);
