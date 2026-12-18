// Story Cottage: the story shelf, Story time (design/screens/StoryTime.dc.html) and Word match.
// The server keeps the answers, checks them, counts stars, gives the finish bonus and opens stories.
import { h, character, starCount, evaBubble, learnLayout } from "./ui.js";
import { getStories, getStory, getWordRound, postAnswer } from "./api.js";
import { play, cheer } from "./sound.js";
import { storyPicture } from "./story-pictures.js";

const say = (template, vals) => template.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? "");
const pickOne = list => list[Math.floor(Math.random() * list.length)];
const newSession = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
const evaPic = () => character("eva", "eva", "Eva the helper robot");
const starLine = n => n ? h("span", { class: "earned" }, h("img", { src: "/img/star.svg", alt: "" }), `+${n}`) : null;

function offline(eva, retry, title = "Story time") {
  return learnLayout({
    place: "Story Cottage", title,
    main: h("p", { class: "lead" }, "Let's try again in a moment."),
    side: [evaBubble(eva.story.offline, h("button", { class: "btn primary", onclick: retry }, "Try again")), evaPic()],
  });
}

// A speech bubble next to Eva whose words can change: say(...parts), plus a row for buttons.
function evaRow(first) {
  const text = h("p", {});
  const actions = h("div", { class: "actions" });
  const bubble = h("div", { class: "bubble", "aria-live": "polite" }, text, actions);
  const row = h("div", { class: "eva-row" }, evaPic(), bubble);
  const set = (...parts) => text.replaceChildren(h("strong", {}, "Eva: "), ...parts);
  set(first);
  return { row, say: set, actions };
}

// ---------- The shelf: pick a story ----------

export async function renderStoryShelf({ me, eva, refresh }) {
  let cottage;
  try { cottage = await getStories(); } catch { return offline(eva, refresh); }
  const lines = eva.story;
  const allDone = cottage.stories.every(s => s.finished);
  const before = new Map(cottage.stories.map((s, i) => [s.id, cottage.stories[i - 1]]));

  return learnLayout({
    cls: "story-shelf",
    place: "Story Cottage", title: "Story time",
    right: starCount(me.stars),
    main: [
      h("div", { class: "menu-head" },
        h("h2", {}, "Pick a story"),
        h("span", { class: "shelf-total" }, `${cottage.finished} of ${cottage.stories.length} stories read`)),
      h("div", { class: "shelf" },
        cottage.stories.map((s, i) => {
          const inner = [
            h("span", { class: "num" }, i + 1),
            h("span", { class: "text" },
              h("span", { class: "name" }, s.title),
              h("span", { class: "line" },
                s.finished ? "Read it again" : s.unlocked ? "New story" : `Finish “${before.get(s.id).title}” first`)),
            s.finished ? h("img", { class: "done-star", src: "/img/star.svg", alt: "Read" }) : null,
          ];
          return s.unlocked
            ? h("a", { class: `story-tile tap ${s.finished ? "read" : "new"}`, href: `#/story/time/${s.id}` }, inner)
            : h("div", { class: "story-tile locked", "aria-disabled": "true" }, inner);
        })),
    ],
    side: [
      evaBubble(allDone ? lines.shelfAllDone : lines.shelf,
        cottage.words ? h("a", { class: "btn", href: "#/story/words" }, "Word match") : null),
      evaPic(),
    ],
  });
}

// ---------- Story time: read and answer ----------

// A paragraph as nodes: the story words as buttons (the first time each appears in the story) and the
// quoted sentence marked.
function paragraphNodes(text, { words, used, quote, onWord }) {
  const parts = [];
  const addWords = (str, inQuote) => {
    if (!words.length) { parts.push(str); return; }
    const re = new RegExp(`\\b(${words.map(w => w.word).join("|")})\\b`, "gi");
    let last = 0, m;
    while ((m = re.exec(str))) {
      const w = words.find(x => x.word.toLowerCase() === m[1].toLowerCase());
      if (used.has(w.word)) continue;
      used.add(w.word);
      parts.push(str.slice(last, m.index));
      parts.push(h("button", { class: "vocab", "data-word": w.word, onclick: () => onWord(w) }, m[1]));
      last = m.index + m[1].length;
    }
    parts.push(str.slice(last));
  };
  const at = quote ? text.indexOf(quote) : -1;
  if (at < 0) addWords(text);
  else {
    addWords(text.slice(0, at));
    const mark = h("mark", { class: "quote" });
    const before = parts.length;
    addWords(quote);
    mark.append(...parts.splice(before));
    parts.push(mark);
    addWords(text.slice(at + quote.length));
  }
  return parts;
}

export async function renderStory(id, ctx) {
  const { eva, refresh } = ctx;
  let s;
  try { s = await getStory(id); } catch (e) {
    if (String(e.message).endsWith("403") || String(e.message).endsWith("404")) { location.hash = "#/story/time"; return h("div"); }
    return offline(eva, refresh);
  }
  const lines = eva.story;
  const state = { session: newSession(), idx: 0, stars: ctx.me.stars, earned: 0, firstTry: 0, finished: null };

  const screen = h("div", { class: "screen-holder" });
  const swap = node => screen.replaceChildren(node);

  function question() {
    const q = s.questions[state.idx];
    let tries = 0, busy = false, done = false;
    const highlight = { para: null, quote: null };

    // The story text, drawn again whenever a part of it is marked.
    const textBox = h("div", { class: "story-text" });
    function drawText() {
      const used = new Set();
      textBox.replaceChildren(
        h("h2", {}, s.title),
        ...s.paragraphs.map((p, i) => h("p", { class: highlight.para === i && !highlight.quote ? "reread" : null },
          paragraphNodes(p, { words: s.words, used, quote: highlight.para === i ? highlight.quote : null, onWord: showWord }))),
        h("div", { class: "words-card" }, h("span", { class: "label" }, "Story words: tap one to see what it means"), wordChips));
    }
    const scrollTo = () => {
      const target = textBox.querySelector("mark.quote, p.reread");
      if (target) target.scrollIntoView({ block: "center", behavior: "smooth" });
    };

    const eva_ = evaRow(state.idx === 0 ? lines.start : pickOne([lines.start, lines.words]));
    const starBox = h("div", { class: "star-slot" }, starCount(state.stars));

    function showWord(w) {
      wordChips.querySelectorAll(".chip-word").forEach(c => c.classList.toggle("on", c.dataset.word === w.word));
      eva_.say(say(lines.means, w));
    }

    const tiles = q.choices.map((c, i) => {
      const tag = h("span", { class: "tag" });
      const tile = h("button", { class: "story-choice", "data-sound": "none", onclick: () => pick(i, tile, tag) },
        h("span", { class: "c" }, c), tag);
      return tile;
    });

    async function pick(chosen, tile, tag) {
      if (busy || done || tile.disabled) return;
      busy = true;
      let res;
      try {
        res = await postAnswer({ game: "story", session: state.session, label: s.title, n: q.n, chosen });
      } catch {
        busy = false;
        eva_.say(lines.offline);
        return;
      }
      busy = false;
      tries++;
      state.stars = res.balance;
      starBox.replaceChildren(starCount(state.stars));
      if (res.finished) state.finished = res.finished;

      if (res.ok) {
        done = true;
        tile.classList.add("right"); tag.textContent = "Yes!";
        cheer({ stars: res.stars });
        tiles.forEach(t => { t.disabled = true; });
        state.earned += res.stars;
        if (tries === 1) state.firstTry++;
        Object.assign(highlight, { para: res.para, quote: res.quote });
        drawText(); scrollTo();
        eva_.say(`${pickOne(lines.yes)} ${lines.quote} `, h("q", {}, res.quote), " ", starLine(res.stars));
        finishQuestion();
        return;
      }

      tile.classList.add("missed"); tile.disabled = true; tag.textContent = "Not quite";
      if (res.answer == null) {
        play("miss");
        Object.assign(highlight, { para: res.para, quote: null });
        drawText(); scrollTo();
        eva_.say(lines.notQuite);
        return;
      }
      // Second miss: show the answer and the sentence that proves it.
      play("reveal");
      done = true;
      tiles.forEach(t => { t.disabled = true; });
      tiles[res.answer].classList.add("shown");
      tiles[res.answer].querySelector(".tag").textContent = "This one";
      Object.assign(highlight, { para: res.para, quote: res.quote });
      drawText(); scrollTo();
      eva_.say(`${lines.reveal} `, h("q", {}, res.quote));
      finishQuestion();
    }

    function finishQuestion() {
      const last = state.idx === s.questions.length - 1;
      eva_.actions.replaceChildren(h("button", { class: "btn primary", onclick: () => {
        state.idx++;
        swap(last ? results() : question());
      } }, last ? "See how I did" : "Next question"));
    }

    const wordChips = h("div", { class: "chips" },
      s.words.map(w => h("button", { class: "chip-word", "data-word": w.word, onclick: () => showWord(w) }, w.word)));

    drawText();
    return learnLayout({
      cls: "story-time",
      place: "Story Cottage · Read and answer", title: "Story time",
      right: h("div", { class: "round-right" },
        h("span", { class: "pill" }, `Question ${state.idx + 1} of ${s.questions.length}`), starBox),
      main: [storyPicture(s.picture), textBox],
      side: [
        h("div", { class: "card question-card" }, h("h2", {}, q.q), h("div", { class: "story-choices" }, tiles)),
        eva_.row,
      ],
    });
  }

  function results() {
    play("done");
    const f = state.finished;
    if (f) setTimeout(() => play("badge"), 900);
    const total = s.questions.length;
    const done = lines.done;
    const line = state.firstTry === total ? done.all : state.firstTry >= 2 ? done.most : done.some;
    const next = f?.opened;
    return learnLayout({
      cls: "story-results",
      place: `Story Cottage · ${s.title}`, title: "Story done!",
      right: starCount(state.stars),
      main: [
        h("img", { class: "big-star", src: "/img/star.svg", alt: "" }),
        h("div", { class: "score" },
          h("span", { class: "big" }, `${state.firstTry} of ${total}`),
          h("span", {}, "right on the first try")),
        h("div", { class: "rewards" },
          h("span", { class: "reward" }, h("img", { src: "/img/star.svg", alt: "" }), `+${state.earned} for answers`),
          f ? h("span", { class: "reward" }, h("img", { src: "/img/star.svg", alt: "" }), `+${f.bonus} for finishing`) : null),
        next ? h("p", { class: "opened" }, say(lines.opened, next)) : null,
      ],
      side: [
        evaBubble(line, h("div", { class: "actions" },
          next ? h("a", { class: "btn primary", href: `#/story/time/${next.id}` }, "Read the new story") : null,
          h("a", { class: `btn ${next ? "" : "primary"}`, href: "#/story/words" }, "Word match"),
          h("a", { class: "btn", href: "#/story/time" }, "All stories"))),
        evaPic(),
      ],
    });
  }

  swap(question());
  return screen;
}

// ---------- Word match: match words to meanings, then fill the gap ----------

export async function renderWordMatch(ctx) {
  const { eva, refresh } = ctx;
  const lines = eva.story;
  let round;
  try { round = await getWordRound(); } catch (e) {
    if (!String(e.message).endsWith("404")) return offline(eva, refresh, "Word match");
    return learnLayout({
      cls: "word-match-empty",
      place: "Story Cottage", title: "Word match", right: starCount(ctx.me.stars),
      main: [h("h2", {}, "Story words come here"),
        h("p", { class: "lead" }, "Every story has words to learn. When you finish a story, its words come here to play."),
        h("div", { class: "place-scene", "aria-hidden": "true" }, h("div", { class: "hill" }), character("bunny", "scene-bunny"))],
      side: [evaBubble(lines.noWords, h("a", { class: "btn primary", href: "#/story/time" }, "Read a story")), evaPic()],
    });
  }

  const state = { stars: ctx.me.stars, earned: 0, firstTry: 0, total: 0, missed: new Set() };
  const screen = h("div", { class: "screen-holder" });
  const swap = node => screen.replaceChildren(node);
  const starBox = () => h("div", { class: "star-slot" }, starCount(state.stars));

  // Part 1: tap a word, then its meaning (or the other way round). A wrong pair wiggles apart.
  function match() {
    const session = newSession();
    const { words, meanings } = round.match;
    const tries = new Map();
    let picked = null, busy = false, matched = 0;
    const stars = starBox();
    const progress = h("span", { class: "pill" });
    const drawProgress = () => { progress.textContent = `Matched ${matched} of ${words.length}`; };
    drawProgress();
    const eva_ = evaRow(lines.match);

    const tile = (kind, value) => {
      const tag = h("span", { class: "tag" });
      const el = h("button", { class: `match-tile ${kind}`, onclick: () => tap(el) },
        h("span", { class: "t" }, value), tag);
      Object.assign(el, { kind, value, tag });
      return el;
    };
    const wordTiles = words.map(w => tile("word", w));
    const meaningTiles = meanings.map(m => tile("meaning", m));

    function tap(el) {
      if (busy || el.disabled) return;
      if (!picked || picked.kind === el.kind) {
        picked?.classList.remove("picked");
        picked = picked === el ? null : el;
        picked?.classList.add("picked");
        return;
      }
      const [w, m] = el.kind === "word" ? [el, picked] : [picked, el];
      picked = null;
      check(w, m);
    }

    async function check(w, m) {
      busy = true;
      let res;
      try {
        res = await postAnswer({ game: "words", mode: "match", session, label: "Word match", n: w.value, chosen: m.value });
      } catch {
        busy = false;
        [w, m].forEach(t => t.classList.remove("picked"));
        eva_.say(lines.offline);
        return;
      }
      busy = false;
      [w, m].forEach(t => t.classList.remove("picked"));
      tries.set(w.value, (tries.get(w.value) || 0) + 1);
      state.stars = res.balance;
      stars.replaceChildren(starCount(state.stars));
      if (res.ok) {
        cheer({ stars: res.stars });
        matched++;
        state.earned += res.stars;
        state.total++;
        if (tries.get(w.value) === 1) state.firstTry++; else state.missed.add(w.value);
        [w, m].forEach(t => { t.disabled = true; t.classList.add("right"); });
        w.tag.textContent = "Yes!";
        // The meaning moves next to its word.
        m.style.order = String(wordTiles.indexOf(w));
        wordTiles.forEach((t, i) => { t.style.order = String(i); });
        meaningTiles.filter(t => !t.disabled).forEach((t, i) => { t.style.order = String(100 + i); });
        drawProgress();
        eva_.say(say(lines.matchYes, { word: w.value, meaning: m.value }), " ", starLine(res.stars));
        if (matched === words.length) {
          eva_.actions.replaceChildren(h("button", { class: "btn primary", onclick: () => swap(gap(0, newSession())) },
            round.gap.length ? "Fill the gap" : "See how I did"));
        }
        return;
      }
      play("miss");
      state.missed.add(w.value);
      [w, m].forEach(t => { t.classList.add("missed", "wiggle"); });
      w.tag.textContent = "Not quite";
      eva_.say(lines.matchMiss);
      setTimeout(() => {
        [w, m].forEach(t => { t.classList.remove("missed", "wiggle"); });
        w.tag.textContent = "";
      }, 900);
    }

    return learnLayout({
      cls: "word-match",
      place: "Story Cottage · Word match", title: "Match the words",
      right: h("div", { class: "round-right" }, progress, stars),
      main: [
        h("h2", {}, "Match each word to what it means"),
        h("div", { class: "board" },
          h("div", { class: "col words" }, wordTiles),
          h("div", { class: "col meanings" }, meaningTiles)),
      ],
      side: [eva_.row],
    });
  }

  // Part 2: a sentence with a missing word and 3 choices.
  function gap(i, session) {
    if (i >= round.gap.length) return results();
    const g = round.gap[i];
    let tries = 0, busy = false, done = false;
    const stars = starBox();
    const eva_ = evaRow(lines.gap);
    const [before, after] = g.sentence.split("___");
    const blank = h("span", { class: "gap-box" });
    const sentence = h("div", { class: "gap-wrap" }, h("p", { class: "gap-sentence" }, before, blank, after));

    const tiles = g.choices.map(c => {
      const tag = h("span", { class: "tag" });
      const el = h("button", { class: "story-choice word", "data-sound": "none", onclick: () => pick(c, el, tag) },
        h("span", { class: "c" }, c), tag);
      return el;
    });

    async function pick(chosen, el, tag) {
      if (busy || done || el.disabled) return;
      busy = true;
      let res;
      try {
        res = await postAnswer({ game: "words", mode: "gap", session, label: "Fill the gap", n: g.n, chosen });
      } catch { busy = false; eva_.say(lines.offline); return; }
      busy = false;
      tries++;
      state.stars = res.balance;
      stars.replaceChildren(starCount(state.stars));
      if (res.ok) {
        done = true;
        cheer({ stars: res.stars });
        el.classList.add("right"); tag.textContent = "Yes!";
        blank.textContent = chosen; blank.classList.add("right");
        state.earned += res.stars; state.total++;
        if (tries === 1) state.firstTry++; else state.missed.add(g.n);
        tiles.forEach(t => { t.disabled = true; });
        eva_.say(`${pickOne(lines.yes)} `, starLine(res.stars));
        next();
        return;
      }
      el.classList.add("missed"); el.disabled = true; tag.textContent = "Not quite";
      state.missed.add(g.n);
      if (!res.answer) { play("miss"); eva_.say(lines.gapMiss); return; }
      play("reveal");
      done = true; state.total++;
      tiles.forEach(t => { t.disabled = true; });
      const right = tiles[g.choices.indexOf(res.answer)];
      right.classList.add("shown"); right.querySelector(".tag").textContent = "This one";
      blank.textContent = res.answer; blank.classList.add("shown");
      eva_.say(say(lines.gapReveal, { word: res.answer }));
      next();
    }

    function next() {
      const last = i === round.gap.length - 1;
      eva_.actions.replaceChildren(h("button", { class: "btn primary", onclick: () => swap(gap(i + 1, session)) },
        last ? "See how I did" : "Next sentence"));
    }

    return learnLayout({
      cls: "word-gap",
      place: "Story Cottage · Word match", title: "Fill the gap",
      right: h("div", { class: "round-right" }, h("span", { class: "pill" }, `Sentence ${i + 1} of ${round.gap.length}`), stars),
      main: [h("h2", {}, "Which word fits?"), sentence],
      side: [h("div", { class: "story-choices" }, tiles), eva_.row],
    });
  }

  function results() {
    play("done");
    const total = state.total;
    const d = lines.wordsDone;
    const line = state.firstTry === total ? d.all : state.firstTry >= total * 0.7 ? d.most : d.some;
    return learnLayout({
      cls: "story-results",
      place: "Story Cottage · Word match", title: "Words done!",
      right: starCount(state.stars),
      main: [
        h("img", { class: "big-star", src: "/img/star.svg", alt: "" }),
        h("div", { class: "score" }, h("span", { class: "big" }, `${state.firstTry} of ${total}`), h("span", {}, "right on the first try")),
        h("div", { class: "rewards" }, h("span", { class: "reward" }, h("img", { src: "/img/star.svg", alt: "" }), `+${state.earned} stars`)),
        state.missed.size
          ? h("div", { class: "practise" }, h("span", {}, "Words to practise:"), [...state.missed].map(w => h("span", { class: "chip-word" }, w)))
          : null,
      ],
      side: [
        evaBubble(line, h("div", { class: "actions" },
          h("button", { class: "btn primary", onclick: () => refresh() }, "Play again"),
          h("a", { class: "btn", href: "#/story/time" }, "Read a story"))),
        evaPic(),
      ],
    });
  }

  swap(match());
  return screen;
}
