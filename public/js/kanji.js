// Kanji Garden: the kanji quiz menu, a round, and the round's results.
// A sentence with one blank; she taps the kanji that fits from four choices (design/screens/Kanji.dc.html).
// The server decides right or wrong, stars, flowers and the order of a round.
import { h, character, starCount, evaBubble, learnLayout } from "./ui.js";
import { getKanjiGarden, getKanjiRound, postAnswer } from "./api.js";
import { play, cheer } from "./sound.js";

// ---------- Small pieces ----------

const FLOWER_COLORS = ["var(--pink)", "var(--rainbow-yellow)", "var(--rainbow-purple)", "var(--rainbow-blue)", "var(--rainbow-orange)"];

// A flower for a bloomed kanji, or a dashed empty spot for one still growing.
export function flower(n, bloomed, size = 30) {
  if (!bloomed) return h("span", { class: "flower empty", style: `width:${size}px;height:${size}px`, "aria-hidden": "true" });
  const fill = FLOWER_COLORS[n % FLOWER_COLORS.length];
  const petals = [0, 72, 144, 216, 288].map(a =>
    `<circle cx="16" cy="8.5" r="6.2" transform="rotate(${a} 16 16)" fill="${fill}" stroke="#35255A" stroke-width="2.2"/>`).join("");
  const el = h("span", { class: "flower", style: `width:${size}px;height:${size}px`, "aria-hidden": "true" });
  el.innerHTML = `<svg viewBox="0 0 32 32">${petals}<circle cx="16" cy="16" r="5" fill="#FFF3C9" stroke="#35255A" stroke-width="2.2"/></svg>`;
  return el;
}

// "[けん]{大会|たいかい}" → parts: text, ruby words, and the one blank.
function parse(q) {
  const parts = [];
  const re = /\{([^|}]+)\|([^}]+)\}|\[([^\]]+)\]|([^{[]+)/g;
  let m;
  while ((m = re.exec(q))) {
    if (m[1]) parts.push({ kanji: m[1], reading: m[2] });
    else if (m[3]) parts.push({ blank: m[3] });
    else parts.push({ text: m[4] });
  }
  return parts;
}

const readingOf = q => parse(q.q).find(p => p.blank)?.blank ?? "";
const isOkurigana = q => q.lv === 5;

// The sentence. `fill` puts a kanji into the blank: { text, state: "right" | "shown" }.
function sentence(q, { fill, vertical = true } = {}) {
  // Vertical text must fit the card in one column: shrink long sentences (76px for up to 7 characters).
  const chars = parse(q.q).reduce((n, p) => n + [...(p.text ?? p.kanji ?? (isOkurigana(q) ? p.blank : "□"))].length, 0);
  const size = vertical ? Math.min(76, Math.floor(540 / (chars + 0.6))) : null;
  return h("p", { class: `sentence ${vertical ? "vertical" : "flat"}`, lang: "ja", style: size ? `font-size:${size}px` : null },
    parse(q.q).map(p => {
      if (p.text) return p.text;
      if (p.kanji) return h("ruby", {}, p.kanji, h("rt", {}, p.reading));
      if (isOkurigana(q)) {
        // Level 5: the reading is underlined and she picks kanji plus okurigana.
        return h("span", { class: `line-blank ${fill ? fill.state : ""}` }, fill ? fill.text : p.blank);
      }
      return h("span", { class: "blank" },
        h("span", { class: `box ${fill ? fill.state : ""}` }, fill ? fill.text : ""),
        h("span", { class: "yomi" }, p.blank));
    }));
}

// English text with Japanese inside: each Japanese run gets its font and never breaks across lines.
const JA = /([\u2e80-\u2fdf\u3000-\u9fff\uff00-\uffef]+)/;
const mixed = text => text.split(JA).map((part, i) =>
  i % 2 ? h("span", { class: "ja", lang: "ja" }, part) : part);

const say = (template, vals) => template.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? "");
const pickOne = list => list[Math.floor(Math.random() * list.length)];
const shuffle = a => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const newSession = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

function roundName(which) {
  if (which === "missed") return "Missed kanji";
  if (which === "all") return "All kanji";
  return `Level ${which}`;
}

function offline(eva, retry) {
  return learnLayout({
    place: "Kanji Garden", title: "Kanji quiz",
    main: h("p", { class: "lead" }, "Let's try again in a moment."),
    side: [evaBubble(eva.kanji.offline, h("button", { class: "btn primary", onclick: retry }, "Try again")),
      character("eva", "eva", "Eva the helper robot")],
  });
}

// ---------- The menu: levels and the garden ----------

export async function renderKanjiMenu({ me, eva, refresh }) {
  let garden;
  try { garden = await getKanjiGarden(); } catch { return offline(eva, refresh); }
  const lines = eva.kanji;
  const missed = garden.missed.length;

  return learnLayout({
    cls: "kanji-menu",
    place: "Kanji Garden", title: "Kanji quiz",
    right: starCount(me.stars),
    main: [
      h("div", { class: "menu-head" },
        h("h2", {}, "Pick a level"),
        h("span", { class: "garden-total" }, `Your garden: ${garden.bloomed} of ${garden.total} flowers`)),
      h("div", { class: "levels" },
        garden.levels.map(l => {
          const grown = l.flowers.filter(f => f.bloomed).length;
          return h("a", { class: "level tap", href: `#/kanji/quiz/${l.lv}` },
            h("span", { class: "name" }, `Level ${l.lv}`),
            h("span", { class: "line" }, l.okurigana ? "With okurigana" : `Kanji ${l.first} to ${l.last}`),
            h("span", { class: "flowers", role: "img", "aria-label": `${grown} of ${l.count} flowers` },
              l.flowers.map(f => flower(f.n, f.bloomed, 28))));
        })),
      h("div", { class: "more" },
        missed
          ? h("a", { class: "game tap", href: "#/kanji/quiz/missed" },
              h("span", { class: "badge kanji", lang: "ja", "aria-hidden": "true" }, "再"),
              h("span", { class: "text" },
                h("span", { class: "name" }, "Practise missed kanji"),
                h("span", { class: "line" }, `${missed} kanji to try again`)))
          : h("div", { class: "game soon", "aria-disabled": "true" },
              h("span", { class: "badge kanji", lang: "ja", "aria-hidden": "true" }, "再"),
              h("span", { class: "text" },
                h("span", { class: "name" }, "Practise missed kanji"),
                h("span", { class: "line" }, "Nothing to practise right now"))),
        h("a", { class: "game tap", href: "#/kanji/quiz/all" },
          h("span", { class: "badge kanji", lang: "ja", "aria-hidden": "true" }, "全"),
          h("span", { class: "text" },
            h("span", { class: "name" }, `All ${garden.total} kanji`),
            h("span", { class: "line" }, "Every level, mixed up")))),
    ],
    side: [evaBubble(missed ? lines.menuMissed : lines.menu), character("eva", "eva", "Eva the helper robot")],
  });
}

// ---------- A round ----------

export async function renderKanjiRound(which, ctx) {
  const { eva, refresh } = ctx;
  let questions, garden;
  try {
    [questions, garden] = await Promise.all([getKanjiRound(which), getKanjiGarden()]);
  } catch { return offline(eva, refresh); }
  if (!questions.length) { location.hash = "#/kanji/quiz"; return h("div"); }

  const lines = eva.kanji;
  const bloomed = new Set(garden.levels.flatMap(l => l.flowers.filter(f => f.bloomed).map(f => f.n)));
  const levelOf = lv => garden.levels.find(l => l.lv === lv);
  const state = {
    session: newSession(), label: roundName(which),
    idx: 0, results: [], stars: ctx.me.stars, earned: 0, newFlowers: [],
  };

  const screen = h("div", { class: "screen-holder" });
  const swap = node => screen.replaceChildren(node);

  function question() {
    const q = questions[state.idx];
    const choices = shuffle([q.answer, ...q.wrong]);
    const reading = readingOf(q);
    let tries = 0, hintShown = false, busy = false, done = false, shownAt = performance.now();

    const card = h("div", { class: "sentence-wrap" }, sentence(q));
    const prompt = h("p", { class: "prompt" },
      isOkurigana(q) ? "Which kanji and kana match the line?" : "Which kanji goes in the box?");
    const bubbleText = h("p", {}, h("strong", {}, "Eva: "), isOkurigana(q) ? lines.startOkurigana : lines.start);
    const bubbleButtons = h("div", { class: "actions" });
    const bubble = h("div", { class: "bubble", "aria-live": "polite" }, bubbleText, bubbleButtons);
    const starBox = h("div", { class: "star-slot" }, starCount(state.stars));

    const evaSays = (...text) => bubbleText.replaceChildren(h("strong", {}, "Eva: "),
      ...text.flatMap(t => typeof t === "string" ? mixed(t) : [t]));
    const hintText = () => `${say(lines.hintIntro, { reading })} ${q.hint || ""}`.trim();

    const hintBtn = h("button", { class: "btn", onclick: () => {
      hintShown = true;
      evaSays(hintText());
      hintBtn.remove();
    } }, "Ask Eva for a hint");
    bubbleButtons.append(hintBtn);

    const tiles = choices.map(c => {
      const label = h("span", { class: "tag" });
      const tile = h("button", { class: `choice ${isOkurigana(q) ? "long" : ""}`, lang: "ja", "data-sound": "none", onclick: () => pick(c, tile, label) },
        h("span", { class: "k" }, c), label);
      return tile;
    });

    async function pick(chosen, tile, label) {
      if (busy || done || tile.disabled) return;
      busy = true;
      tries++;
      let res;
      try {
        res = await postAnswer({ game: "kanji", session: state.session, label: state.label, n: q.n, chosen,
          ms: Math.round(performance.now() - shownAt), hint: hintShown });
      } catch {
        // Can't reach the server: check it here so she can keep going. No stars are saved.
        res = { ok: chosen === q.answer, stars: 0, balance: state.stars, bloomed: false };
      }
      busy = false;
      state.stars = res.balance;
      starBox.replaceChildren(starCount(state.stars));

      if (res.ok) {
        done = true;
        tile.classList.add("right"); label.textContent = "Yes!";
        cheer({ stars: res.stars, bloomed: res.bloomed });
        tiles.forEach(t => { t.disabled = true; });
        card.replaceChildren(sentence(q, { fill: { text: q.answer, state: "right" } }));
        state.earned += res.stars;
        if (res.bloomed) { state.newFlowers.push(q.n); bloomed.add(q.n); drawGarden(); }
        state.results.push({ q, ok: tries === 1, tries });
        const starLine = res.stars ? h("span", { class: "earned" }, h("img", { src: "/img/star.svg", alt: "" }), `+${res.stars}`) : null;
        evaSays(`${pickOne(lines.yes)} It is ${q.answer}. `, starLine, res.bloomed ? ` ${lines.flower}` : "");
        finishQuestion();
        return;
      }

      tile.classList.add("missed"); tile.disabled = true; label.textContent = "Not quite";
      play(tries < 2 ? "miss" : "reveal");
      if (tries < 2) {
        hintShown = true;
        hintBtn.remove();
        evaSays(`${lines.notQuite} ${hintText()}`);
        shownAt = performance.now();
        return;
      }
      // Second miss: show her the answer and move on. It comes back sooner next round.
      done = true;
      tiles.forEach(t => { t.disabled = true; });
      const right = tiles.find(t => t.querySelector(".k").textContent === q.answer);
      right.classList.add("shown"); right.querySelector(".tag").textContent = "This one";
      card.replaceChildren(sentence(q, { fill: { text: q.answer, state: "shown" } }));
      state.results.push({ q, ok: false, tries });
      evaSays(say(lines.reveal, { answer: q.answer }));
      finishQuestion();
    }

    function finishQuestion() {
      const last = state.idx === questions.length - 1;
      bubbleButtons.replaceChildren(h("button", { class: "btn primary", onclick: () => {
        state.idx++;
        last ? swap(results()) : swap(question());
      } }, last ? "See how I did" : "Next"));
    }

    const gardenStrip = h("div", { class: "garden-strip" });
    function drawGarden() {
      const l = levelOf(q.lv);
      gardenStrip.replaceChildren(
        h("span", {}, `Your garden · Level ${q.lv}`),
        h("span", { class: "flowers", role: "img",
          "aria-label": `${l.flowers.filter(f => bloomed.has(f.n)).length} of ${l.count} flowers` },
          l.flowers.map(f => flower(f.n, bloomed.has(f.n), 26))));
    }
    drawGarden();

    return learnLayout({
      cls: "kanji-round",
      place: `Kanji Garden · ${state.label}`, title: "Find the kanji that fits",
      right: h("div", { class: "round-right" },
        h("span", { class: "pill" }, `${state.idx + 1} of ${questions.length}`), starBox),
      main: [prompt, card],
      side: [
        h("div", { class: `choices ${isOkurigana(q) ? "long" : ""}` }, tiles),
        h("div", { class: "eva-row" }, character("eva", "eva", "Eva the helper robot"), bubble),
        gardenStrip,
      ],
    });
  }

  function results() {
    play("done");
    const right = state.results.filter(r => r.ok).length;
    const total = state.results.length;
    const pct = right / total;
    const done = lines.done;
    const line = pct === 1 ? done.all : pct >= 0.8 ? done.most : pct >= 0.5 ? done.some : done.few;
    const missed = state.results.filter(r => !r.ok);

    const again = h("button", { class: `btn ${missed.length ? "" : "primary"}`, onclick: () => refresh() }, "Play again");
    const practise = missed.length
      ? h("a", { class: "btn primary", href: "#/kanji/quiz/missed",
          onclick: e => { if (location.hash === "#/kanji/quiz/missed") { e.preventDefault(); refresh(); } } },
          "Practise missed kanji")
      : null;

    return learnLayout({
      cls: "kanji-results",
      place: `Kanji Garden · ${state.label}`, title: "Round done!",
      right: starCount(state.stars),
      main: [
        h("div", { class: "score" },
          h("span", { class: "big" }, `${right} of ${total}`),
          h("span", {}, "right on the first try")),
        h("div", { class: "rewards" },
          h("span", { class: "reward" }, h("img", { src: "/img/star.svg", alt: "" }), `+${state.earned} stars`),
          state.newFlowers.length
            ? h("span", { class: "reward" },
                h("span", { class: "flowers" }, state.newFlowers.slice(0, 8).map(n => flower(n, true, 34))),
                `${state.newFlowers.length} new ${state.newFlowers.length === 1 ? "flower" : "flowers"}`)
            : null),
        missed.length
          ? [h("h2", {}, "Practise these"),
             h("ul", { class: "missed-list" },
               missed.map(r => h("li", {},
                 h("span", { class: "k", lang: "ja" }, r.q.answer),
                 sentence(r.q, { fill: { text: r.q.answer, state: "right" }, vertical: false }))))]
          : [h("p", { class: "lead" }, "No kanji to practise from this round!"),
             h("div", { class: "place-scene", "aria-hidden": "true" },
               h("div", { class: "hill" }), character("bunny", "scene-bunny"))],
      ],
      side: [
        evaBubble(line, h("div", { class: "actions" }, practise, again,
          h("a", { class: "btn", href: "#/kanji/quiz" }, "Pick a level"))),
        character("eva", "eva", "Eva the helper robot"),
      ],
    });
  }

  swap(question());
  return screen;
}
