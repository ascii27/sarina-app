// The app shell: scales the 1180 x 820 frame to the screen and switches screens by URL hash
// (#/home, #/math, ...), so a reload keeps her place and the iPad's back gesture works.
import { getMe, getContent } from "./api.js";
import { h } from "./ui.js";
import { wireTaps } from "./sound.js";
import { renderHome } from "./home.js";
import { renderPlace } from "./place.js";
import { placeById } from "./places.js";
import { renderKanjiMenu, renderKanjiRound } from "./kanji.js";
import { renderStoryShelf, renderStory, renderWordMatch } from "./story.js";
import { renderSpellMenu, renderSpellList, renderSpellRound } from "./spelling.js";
import { renderTrickList, renderTrickUnit, renderLesson, renderTry, renderSpeedy, renderWarmup } from "./math.js";

const frame = document.getElementById("frame");
const stage = document.getElementById("stage");

function fit() {
  const s = getComputedStyle(stage);
  const w = stage.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  const hgt = stage.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
  document.documentElement.style.setProperty("--scale", Math.min(w / 1180, hgt / 820));
}
addEventListener("resize", fit);
fit();
wireTaps();

let eva = null;
const fallbackMe = { stars: 0, owned: [], outfit: [], unicornName: null };

// Route → [place id for the background, render function]. A render function may be async.
//   #/kanji/quiz          the kanji quiz menu (levels and flowers)
//   #/kanji/quiz/<which>  a round: a level number, "missed" or "all"
//   #/math/tricks         the number tricks
//   #/math/trick/<id>[/see|/try|/speedy]  one trick, or one of its three stages
//   #/math/warmup         the daily warm-up
//   #/story/time          the story shelf;  #/story/time/<id>  one story and its questions
//   #/story/words         Word match: match words to meanings, then fill the gap
//   #/story/spell         the Spelling bee lists;  #/story/spell/<list>  one list and its words
//   #/story/spell/<list|missed>/<practice|test>  a round
// Math lessons and "try it" use the lilac lesson background; the rest of Math Meadow is mint.
function route(hash) {
  const [name, game, which, stage] = hash.replace(/^#\/?/, "").split("/");
  if (name === "kanji" && game === "quiz") {
    return ["kanji", which ? ctx => renderKanjiRound(which, ctx) : renderKanjiMenu];
  }
  if (name === "story" && game === "time") {
    return ["story", /^\d+$/.test(which) ? ctx => renderStory(Number(which), ctx) : renderStoryShelf];
  }
  if (name === "story" && game === "words") return ["story", renderWordMatch];
  if (name === "story" && game === "spell") {
    if (which && ["practice", "test"].includes(stage)) return ["story", ctx => renderSpellRound(which, stage, ctx)];
    return ["story", which ? ctx => renderSpellList(which, ctx) : renderSpellMenu];
  }
  if (name === "math" && game === "tricks") return ["math", renderTrickList];
  if (name === "math" && game === "warmup") return ["math", renderWarmup];
  if (name === "math" && game === "trick" && /^\d+$/.test(which)) {
    const id = Number(which);
    if (stage === "see") return ["math-lesson", ctx => renderLesson(id, ctx)];
    if (stage === "try") return ["math-lesson", ctx => renderTry(id, ctx)];
    if (stage === "speedy") return ["math", ctx => renderSpeedy(id, ctx)];
    return ["math", ctx => renderTrickUnit(id, ctx)];
  }
  const place = placeById(name);
  if (place) return [place.id, ctx => renderPlace(place, ctx)];
  return ["home", renderHome];
}

let showing = 0;
async function show() {
  const ticket = ++showing;
  const [placeId, render] = route(location.hash);
  if (placeId === "home" && location.hash !== "#/home") history.replaceState(null, "", "#/home");
  const me = await getMe().catch(() => fallbackMe);
  const screen = await render({ me, eva, refresh: show });
  if (ticket !== showing) return; // she moved on while this screen was loading
  document.body.dataset.place = placeId;
  frame.replaceChildren(screen);
}

async function start() {
  try {
    eva = await getContent("eva");
  } catch {
    frame.replaceChildren(h("div", { class: "screen", style: "display:grid;place-items:center" },
      h("div", { class: "bubble", style: "width:420px" },
        h("p", {}, h("strong", {}, "Eva: "), "I can't reach the app right now. Let's try again."),
        h("button", { class: "btn primary", onclick: () => location.reload() }, "Try again"))));
    return;
  }
  addEventListener("hashchange", show);
  // Coming back to the app refreshes her star count.
  addEventListener("pageshow", e => { if (e.persisted) show(); });
  show();
}

start();
