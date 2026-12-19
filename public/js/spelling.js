// Story Cottage: the Spelling bee. The word lists, one list's page, and a round: practice (letter
// tiles, a first-letter hint) or a test (an A to Z keyboard, one try, no hints).
// Eva says each word and a sentence with it in the Kokoro voice (public/js/voice.js).
// The server keeps the rules: which lists are open, checking a spelling, stars and the perfect-test bonus.
import { h, svg, ICONS, character, starCount, evaBubble, learnLayout } from "./ui.js";
import { getSpelling, getSpellingList, getSpellingRound, postAnswer } from "./api.js";
import { play, cheer } from "./sound.js";
import { setVoice, prepare, speak, stop, unlock, useIpadVoice, voiceState, onVoiceChange, clipReady } from "./voice.js";

const say = (template, vals) => template.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? "");
const pickOne = list => list[Math.floor(Math.random() * list.length)];
const newSession = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
const evaPic = () => character("eva", "eva", "Eva the helper robot");
const starLine = n => n ? h("span", { class: "earned" }, h("img", { src: "/img/star.svg", alt: "" }), `+${n}`) : null;
const PLACE = "Story Cottage · Spelling bee";

// Leaving a screen stops Eva mid-word.
addEventListener("hashchange", () => stop());

let lines = null; // eva.spelling, set by each screen

function offline(eva, retry, title = "Spelling bee") {
  return learnLayout({
    place: "Story Cottage", title,
    main: h("p", { class: "lead" }, "Let's try again in a moment."),
    side: [evaBubble(eva.spelling.offline, h("button", { class: "btn primary", onclick: retry }, "Try again")), evaPic()],
  });
}

// A speech bubble next to Eva whose words can change, with a row for buttons.
function evaRow(first) {
  const text = h("p", {});
  const actions = h("div", { class: "actions" });
  const bubble = h("div", { class: "bubble", "aria-live": "polite" }, text, actions);
  const row = h("div", { class: "eva-row" }, evaPic(), bubble);
  const set = (...parts) => text.replaceChildren(h("strong", {}, "Eva: "), ...parts);
  set(first);
  return { row, say: set, actions };
}

// "Getting my voice ready… 40%" with a way out, shown while the Kokoro model downloads. One listener
// updates every status box on the screen.
function voiceStatus() {
  const el = h("div", { class: "voice-status", "aria-live": "polite" });
  draw(el, voiceState());
  return el;
}
function draw(el, s) {
  if (s.engine === "kokoro" && s.phase === "loading") {
    el.hidden = false;
    el.replaceChildren(
      h("span", { class: "vs-text" }, s.progress >= 100 ? lines.almost : s.progress ? say(lines.loadingPct, { pct: s.progress }) : lines.loading),
      h("span", { class: "vs-bar", "aria-hidden": "true" }, h("span", { style: `width:${s.progress || 0}%` })),
      h("button", { class: "btn small", onclick: () => useIpadVoice() }, lines.ipadButton));
  } else {
    el.hidden = true;
    el.replaceChildren();
  }
}
// Words whose clip isn't made yet look "getting ready" (elements with data-say).
function drawWaiting(s = voiceState()) {
  document.querySelectorAll("[data-say]").forEach(el =>
    el.classList.toggle("waiting", s.engine === "kokoro" && !clipReady(el.dataset.say)));
}
onVoiceChange(s => {
  document.querySelectorAll(".voice-status").forEach(el => draw(el, s));
  drawWaiting(s);
});

// Eva says a word. While its clip is still being made, the button pulses and says so.
async function sayIt(el, text, waitLabel) {
  unlock();
  const label = el.querySelector(".label");
  const waiting = voiceState().engine === "kokoro" && !clipReady(text);
  el.classList.add("talking");
  if (waiting && label && waitLabel) { label.dataset.was ??= label.textContent; label.textContent = waitLabel; }
  await speak(text);
  el.classList.remove("talking");
  if (label?.dataset.was) { label.textContent = label.dataset.was; delete label.dataset.was; }
}

// ---------- The lists ----------

let menuTab = "2";
const TABS = [["2", "Grade 2"], ["3", "Grade 3"], ["story", "Story words"]];

export async function renderSpellMenu({ me, eva, refresh }) {
  lines = eva.spelling;
  let menu;
  try { menu = await getSpelling(); } catch { return offline(eva, refresh); }
  setVoice(menu.voice);
  const grade3Open = menu.lists.some(l => l.grade === 3 && l.unlocked);
  const storyOpen = menu.lists.some(l => l.grade === "story" && l.unlocked);

  const grid = h("div", { class: "spell-lists" });
  const tabs = h("div", { class: "tabs", role: "tablist" });
  const bubble = h("div", { class: "bubble" });

  function eva_() {
    const text = menuTab === "3" && !grade3Open
      ? say(lines.menuGrade3Locked, { left: menu.unlockGrade3 - menu.learnedGrade2 })
      : menuTab === "story" ? (storyOpen ? lines.menuStory : lines.menuNoStory)
      : menu.missed ? lines.missed : lines.menu;
    bubble.replaceChildren(h("p", {}, h("strong", {}, "Eva: "), text),
      ...(menu.missed ? [h("a", { class: "btn primary", href: "#/story/spell/missed/practice", onclick: unlock },
        say(lines.missedButton, { n: menu.missed }))] : []));
  }

  function drawTab() {
    tabs.replaceChildren(...TABS.map(([id, label]) => h("button", {
      class: `tab ${menuTab === id ? "on" : ""}`, role: "tab", "aria-selected": String(menuTab === id),
      onclick: () => { menuTab = id; drawTab(); },
    }, label)));
    const lists = menu.lists.filter(l => String(l.grade) === menuTab);
    grid.replaceChildren(...lists.map((l, i) => {
      const locked = l.grade === 3 ? `Learn ${menu.unlockGrade3} grade 2 lists first` : "Finish the story first";
      const inner = [
        h("span", { class: "num" }, l.grade === "story" ? l.id.slice(1) : i + 1),
        h("span", { class: "text" },
          h("span", { class: "name" }, l.title),
          h("span", { class: "line" }, l.unlocked ? l.sample.join(", ") + (l.count > 3 ? " …" : "") : locked)),
        l.missed ? h("span", { class: "chip" }, `${l.missed} to practise`) : null,
        l.learned ? h("img", { class: "done-star", src: "/img/star.svg", alt: "Learned" }) : null,
      ];
      return l.unlocked
        ? h("a", { class: `story-tile spell-tile tap ${l.learned ? "read" : "new"}`, href: `#/story/spell/${l.id}` }, inner)
        : h("div", { class: "story-tile spell-tile locked", "aria-disabled": "true" }, inner);
    }));
    eva_();
  }
  drawTab();
  prewarm(menu);

  const learned = menu.lists.filter(l => l.learned).length;
  return learnLayout({
    cls: "spell-menu",
    place: "Story Cottage", title: "Spelling bee",
    right: starCount(me.stars),
    main: [
      h("div", { class: "menu-head" }, tabs, h("span", { class: "shelf-total" }, `${learned} ${learned === 1 ? "list" : "lists"} learned`)),
      grid,
    ],
    side: [bubble, evaPic()],
  });
}

// Get the voice ready on the lists screen, before she picks: the model, and the clips for the list she
// is most likely to open next (the first open list she hasn't learned).
async function prewarm(menu) {
  const next = menu.lists.find(l => l.unlocked && !l.learned && l.grade === 2) ||
    menu.lists.find(l => l.unlocked && !l.learned);
  if (!next) return;
  try { prepare((await getSpellingList(next.id)).words.map(w => w.say)); } catch { /* it is made later */ }
}

// ---------- One list: hear the words, then practise or take the test ----------

export async function renderSpellList(id, { me, eva, refresh }) {
  lines = eva.spelling;
  let list;
  try { list = await getSpellingList(id); } catch (e) {
    if (/40[34]$/.test(e.message)) { location.hash = "#/story/spell"; return h("div"); }
    return offline(eva, refresh);
  }
  setVoice(list.voice);
  prepare(list.words.map(w => w.say));

  const bubble = evaBubble(list.learned ? lines.listLearned : lines.list);
  const evaSay = text => bubble.querySelector("p").replaceChildren(h("strong", {}, "Eva: "), text);
  const words = list.words.map(w => {
    const el = h("button", { class: `spell-word ${w.missed ? "missed" : ""}`, "data-sound": "none", "data-say": w.say, onclick: async () => {
      if (voiceState().engine === "kokoro" && !clipReady(w.say)) evaSay(say(lines.wordWait, { word: w.word }));
      await sayIt(el, w.say);
      evaSay(list.learned ? lines.listLearned : lines.list);
    } }, svg(ICONS.soundOn), h("span", {}, w.word), w.missed ? h("span", { class: "tag" }, "practise") : null);
    return el;
  });
  setTimeout(drawWaiting, 0);

  return learnLayout({
    cls: "spell-list",
    place: PLACE, title: list.title,
    right: starCount(me.stars),
    main: [
      h("div", { class: "menu-head" },
        h("h2", {}, "Tap a word to hear it"),
        h("span", { class: "shelf-total" }, list.learned ? "Learned" : list.pattern)),
      h("div", { class: "spell-words" }, words),
      h("div", { class: "spell-go" },
        h("a", { class: "btn primary", href: `#/story/spell/${list.id}/practice`, onclick: unlock }, "Practice"),
        h("a", { class: "btn", href: `#/story/spell/${list.id}/test`, onclick: unlock }, "Take the test"),
        h("a", { class: "btn", href: "#/story/spell" }, "All lists")),
    ],
    side: [
      voiceStatus(),
      bubble,
      evaPic(),
    ],
  });
}

// ---------- A round ----------

const KEYS = ["abcdefghi", "jklmnopqr", "stuvwxyz"];

export async function renderSpellRound(id, mode, ctx) {
  const { eva, refresh } = ctx;
  lines = eva.spelling;
  let round;
  try { round = await getSpellingRound(id, mode); } catch (e) {
    if (/40[34]$/.test(e.message)) { location.hash = "#/story/spell"; return h("div"); }
    return offline(eva, refresh, mode === "test" ? "Spelling test" : "Practice");
  }
  setVoice(round.voice);
  prepare(round.items.map(i => i.say));
  const test = mode === "test";
  const state = { session: newSession(), stars: ctx.me.stars, earned: 0, firstTry: 0, missed: [], perfect: null };
  const screen = h("div", { class: "screen-holder" });
  const swap = node => screen.replaceChildren(node);

  function word(idx) {
    if (idx >= round.items.length) return results();
    const item = round.items[idx];
    const n = item.n.length;
    let tries = 0, busy = false, done = false, hint = false;
    const starBox = h("div", { class: "star-slot" }, starCount(state.stars));
    const eva_ = evaRow(idx === 0 ? (test ? lines.testStart : lines.practiceStart) : lines.listen);

    // Listen: the word and its sentence. "Say it again" plays it once more.
    const listenBtn = h("button", { class: "listen", "data-sound": "none", "data-say": item.say, "aria-label": "Say it again", onclick: () => listen() },
      svg(ICONS.soundOn), h("span", { class: "label" }, "Say it again"));
    const listen = () => sayIt(listenBtn, item.say, lines.listenWait);
    const [before, after] = item.gap.split("___");
    const sentence = h("p", { class: "spell-sentence" }, before, h("span", { class: "gap-box small", "aria-label": "the word" }), after);

    // The boxes: practice has one per letter; a test grows as she types.
    const slotsEl = h("div", { class: "slots", style: `--n:${Math.max(n, 6)}` });
    const feedback = h("div", { class: "spell-feedback", "aria-live": "polite" });
    const checkBtn = h("button", { class: "btn primary check", "data-sound": "none", onclick: () => done ? next() : check() }, "Check");

    // Practice: tiles fill the boxes from the left; tap a filled box to send its tile back.
    const slots = Array.from({ length: n }, () => ({ tile: null, kept: false }));
    const tiles = (item.tiles || []).map(c => {
      const el = h("button", { class: "tile", "data-sound": "none", onclick: () => place(el) }, c);
      el.letter = c;
      return el;
    });
    // Test: the letters she typed.
    let typed = [];

    function drawSlots(marks) {
      if (test) {
        // Her letters, then a dashed box for the next one.
        const shown = done || typed.length >= 20 ? typed : [...typed, ""];
        slotsEl.style.setProperty("--n", Math.max(shown.length, 6));
        slotsEl.replaceChildren(...shown.map((c, i) => h("span", {
          class: `slot ${marks ? (marks[i] ? "right" : "missed") : ""} ${!done && i === typed.length ? "active" : ""}`,
        }, c)));
      } else {
        const firstEmpty = slots.findIndex(s => !s.tile);
        slotsEl.replaceChildren(...slots.map((s, i) => h("button", {
          class: `slot ${s.kept ? "right" : ""} ${s.hint ? "hint" : ""} ${marks?.[i] === false ? "missed" : ""} ${!done && i === firstEmpty ? "active" : ""}`,
          "data-sound": "none", disabled: done || s.kept || !s.tile, onclick: () => unplace(i),
        }, s.tile ? s.tile.letter : "")));
      }
      const ready = test ? typed.length > 0 : slots.every(s => s.tile);
      checkBtn.disabled = !done && (!ready || busy);
    }

    function place(el) {
      if (done || busy || el.disabled) return;
      const i = slots.findIndex(s => !s.tile);
      if (i < 0) return;
      play("key", i % 10);
      slots[i].tile = el; el.disabled = true; el.classList.add("used");
      feedback.textContent = "";
      drawSlots();
    }
    function unplace(i) {
      const s = slots[i];
      if (done || busy || s.kept || !s.tile) return;
      play("tap");
      s.tile.disabled = false; s.tile.classList.remove("used");
      s.tile = null;
      drawSlots();
    }

    // The first-letter hint (practice): Eva puts the first letter in the first box.
    function giveHint() {
      if (done || busy || slots[0].kept) return;
      hint = true;
      if (slots[0].tile) { slots[0].tile.disabled = false; slots[0].tile.classList.remove("used"); slots[0].tile = null; }
      const tile = tiles.find(t => !t.disabled && t.letter === item.n[0]) ||
        slots.find((s, i) => i > 0 && !s.kept && s.tile?.letter === item.n[0])?.tile;
      if (!tile) return;
      const from = slots.findIndex(s => s.tile === tile);
      if (from > 0) slots[from].tile = null;
      tile.disabled = true; tile.classList.add("used");
      Object.assign(slots[0], { tile, kept: true, hint: true });
      eva_.say(say(lines.hint, { letter: item.n[0] }));
      hintBtn.remove();
      drawSlots();
    }
    const hintBtn = h("button", { class: "btn", onclick: giveHint }, "First letter");
    if (!test) eva_.actions.append(hintBtn);

    function type(c) {
      if (done || busy || typed.length >= 20) return;
      play("key", (c.charCodeAt(0) - 97) % 10);
      typed.push(c);
      drawSlots();
    }
    function backspace() {
      if (done || busy || !typed.length) return;
      typed.pop();
      drawSlots();
    }
    const keyboard = h("div", { class: "keyboard" },
      KEYS.map((row, r) => h("div", { class: "krow" },
        [...row].map(c => h("button", { class: "kkey", "data-sound": "none", onclick: () => type(c) }, c)),
        r === 2 ? h("button", { class: "kkey del", "aria-label": "Delete", onclick: backspace }, "Delete") : null)));

    async function check() {
      if (busy || done) return;
      const chosen = test ? typed.join("") : slots.map(s => s.tile.letter).join("");
      busy = true; drawSlots();
      let res;
      try {
        res = await postAnswer({ game: "spelling", session: state.session, label: round.title, list: item.list,
          mode, n: item.n, chosen, hint });
      } catch {
        busy = false; drawSlots();
        eva_.say(lines.offline);
        return;
      }
      busy = false;
      tries++;
      state.stars = res.balance;
      starBox.replaceChildren(starCount(state.stars));
      if (res.perfect) state.perfect = res.perfect;

      if (res.ok) {
        done = true;
        cheer({ stars: res.stars });
        state.earned += res.stars;
        if (tries === 1) state.firstTry++;
        if (test) drawSlots(res.right); else { slots.forEach(s => { s.kept = true; }); drawSlots(); }
        slotsEl.classList.add("all-right");
        feedback.textContent = "Yes!";
        eva_.say(`${pickOne(lines.yes)} `, starLine(res.stars));
        finish();
        return;
      }
      if (!state.missed.includes(item.n)) state.missed.push(item.n);
      if (res.answer) { reveal(res); return; }
      if (res.show) { showWord(res); return; }
      // A first miss: letters in the right place stay; the others go back to the tray.
      play("miss");
      const right = res.right;
      slots.forEach((s, i) => {
        if (right[i]) s.kept = true;
      });
      busy = true;
      drawSlots(right);
      feedback.textContent = "Not quite";
      eva_.say(right.some(Boolean) ? lines.kept : lines.keptNone);
      setTimeout(() => {
        busy = false;
        if (done) return;
        slots.forEach(s => {
          if (s.kept || !s.tile) return;
          s.tile.disabled = false; s.tile.classList.remove("used"); s.tile = null;
        });
        drawSlots();
      }, 900);
    }

    // After the second miss: Eva shows the word for a few seconds, then she tries once more.
    function showWord(res) {
      play("reveal");
      busy = true;
      feedback.textContent = "Not quite";
      eva_.say(lines.show);
      slots.forEach((s, i) => { if (s.tile) { s.tile.disabled = false; s.tile.classList.remove("used"); } s.tile = null; s.kept = false; s.hint = false; });
      tiles.forEach(t => { t.disabled = true; });
      slotsEl.replaceChildren(...[...res.show].map(c => h("span", { class: "slot shown" }, c)));
      checkBtn.disabled = true;
      setTimeout(() => {
        if (done) return;
        busy = false;
        tiles.forEach(t => { t.disabled = false; t.classList.remove("used"); });
        feedback.textContent = "";
        eva_.say(lines.showAgain);
        drawSlots();
        listen();
      }, res.showMs || round.showMs || 3000);
    }

    // The last try missed: show the word and move on.
    function reveal(res) {
      play("reveal");
      done = true;
      if (test) drawSlots(res.right);
      feedback.replaceChildren(test ? "Not quite. " : "", h("span", { class: "answer-box" }, res.answer));
      if (!test) slotsEl.replaceChildren(...[...res.answer].map(c => h("span", { class: "slot shown" }, c)));
      tiles.forEach(t => { t.disabled = true; });
      eva_.say(say(test ? lines.testMiss : lines.answer, { word: res.answer }));
      finish();
    }

    function finish() {
      hintBtn.remove();
      tiles.forEach(t => { t.disabled = true; });
      keyboard.classList.add("off");
      checkBtn.textContent = idx === round.items.length - 1 ? "See how I did" : "Next word";
      checkBtn.disabled = false;
      checkBtn.dataset.sound = "tap";
    }
    function next() {
      unlock();
      swap(word(idx + 1));
    }

    drawSlots();
    setTimeout(drawWaiting, 0);
    // Say the word as soon as the screen is up.
    setTimeout(listen, 250);

    return learnLayout({
      cls: `spell-round ${mode}`,
      place: `Spelling bee · ${round.title}`, title: test ? "Spelling test" : "Practice",
      right: h("div", { class: "round-right" }, h("span", { class: "pill" }, `Word ${idx + 1} of ${round.items.length}`), starBox),
      main: [
        h("div", { class: "listen-row" }, listenBtn, sentence),
        voiceStatus(),
        h("div", { class: "slots-wrap" }, slotsEl, feedback),
        test ? keyboard : h("div", { class: "tray" }, tiles),
        h("div", { class: "check-row" }, checkBtn),
      ],
      side: [eva_.row],
    });
  }

  function results() {
    play("done");
    const total = round.items.length;
    const p = state.perfect;
    if (p) setTimeout(() => play("badge"), 900);
    const d = lines.done;
    const line = p ? `${p.learnedNow ? lines.perfect : lines.perfectAgain}${p.opened ? " " + lines.opened : ""}`
      : test ? (state.firstTry === total ? d.all : lines.testDone)
      : state.firstTry === total ? d.all : state.firstTry >= total * 0.7 ? d.most : d.some;
    const listId = round.id;
    const isList = listId !== "missed";
    return learnLayout({
      cls: "story-results spell-results",
      place: `Spelling bee · ${round.title}`, title: test ? "Test done!" : "Practice done!",
      right: starCount(state.stars),
      main: [
        h("img", { class: "big-star", src: "/img/star.svg", alt: "" }),
        h("div", { class: "score" },
          h("span", { class: "big" }, `${state.firstTry} of ${total}`),
          h("span", {}, test ? "spelled right" : "right on the first try")),
        h("div", { class: "rewards" },
          h("span", { class: "reward" }, h("img", { src: "/img/star.svg", alt: "" }), `+${state.earned} for words`),
          p ? h("span", { class: "reward" }, h("img", { src: "/img/star.svg", alt: "" }), `+${p.bonus} for a perfect test`) : null),
        p?.opened ? h("p", { class: "opened" }, lines.opened) : null,
        state.missed.length
          ? h("div", { class: "practise" }, h("span", {}, "Words to practise:"), state.missed.map(w => h("span", { class: "chip-word" }, w)))
          : null,
      ],
      side: [
        evaBubble(line, h("div", { class: "actions" },
          test && !p && isList ? h("a", { class: "btn primary", href: `#/story/spell/${listId}/practice`, onclick: unlock }, "Practise") : null,
          !test && isList ? h("a", { class: "btn primary", href: `#/story/spell/${listId}/test`, onclick: unlock }, "Take the test") : null,
          h("button", { class: `btn ${(!isList || p) ? "primary" : ""}`, onclick: () => { unlock(); refresh(); } }, test ? "Test again" : "Practise again"),
          h("a", { class: "btn", href: "#/story/spell" }, "All lists"))),
        evaPic(),
      ],
    });
  }

  swap(word(0));
  return screen;
}
