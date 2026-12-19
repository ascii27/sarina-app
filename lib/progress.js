// Game rules that work on the history file: stars, the star balance and her profile.
// The history is append-only. Every row is one of:
//   answer  (no `type`)   { t, session, label, game, n, chosen, ok, try, ms, hint, stars }
//                         math answers also have { unit, mode, fast } (see lib/math.js)
//   lesson  type "lesson" { t, game, unit }  she watched a trick lesson to the end
//   bonus   type "bonus"  { t, reason, stars }   reason "story": she finished a story (see lib/story.js),
//                         reason "spelling": a perfect spelling test (see lib/spelling.js)
//   buy     type "buy"    { t, item, cost }
//   unicorn type "unicorn"{ t, name?, outfit? }
// Rows written before the unicorn world have no `game` and no `stars`: they are kanji answers.

const GAMES = ["kanji", "math", "story", "words", "spelling"];

const gameOf = row => row.game || "kanji";
const isAnswer = row => !row.type;

// Stars for one answer: 2 for right on the first try with no hint, 1 for any other right answer.
// Games that time answers (math) pass `fast`, and then 2 stars also need a fast answer.
// Games that pass `starTries` (Story Cottage: 2) give no stars after that many tries.
function starsForAnswer({ ok, attempt, hint, fast = true, starTries = Infinity }) {
  if (!ok || attempt > starTries) return 0;
  return attempt === 1 && !hint && fast ? 2 : 1;
}

// Old kanji rows had one try and no hints, so a right answer there was a first try.
function rowStars(row) {
  if (typeof row.stars === "number") return row.stars;
  if (isAnswer(row)) return starsForAnswer({ ok: row.ok, attempt: 1, hint: false });
  return 0;
}

// How many times this question was already tried in this session (so the next try is that + 1).
function priorTries(rows, { session, game, n }) {
  let count = 0;
  for (const r of rows) {
    if (isAnswer(r) && r.session === session && gameOf(r) === game && r.n === n) count++;
  }
  return count;
}

// Her profile, worked out from the whole history. The balance is never stored.
function profile(rows) {
  let earned = 0, spent = 0;
  const owned = new Set();
  let outfit = [], unicornName = null;
  for (const r of rows) {
    earned += rowStars(r);
    if (r.type === "buy") { spent += r.cost || 0; owned.add(r.item); }
    if (r.type === "unicorn") {
      if (typeof r.name === "string") unicornName = r.name;
      if (Array.isArray(r.outfit)) outfit = r.outfit.filter(i => owned.has(i));
    }
  }
  return { stars: earned - spent, earned, owned: [...owned], outfit, unicornName };
}

module.exports = { GAMES, gameOf, isAnswer, starsForAnswer, rowStars, priorTries, profile };
