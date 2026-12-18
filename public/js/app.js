// The app shell: scales the 1180 x 820 frame to the screen and switches screens by URL hash
// (#/home, #/math, ...), so a reload keeps her place and the iPad's back gesture works.
import { getMe, getContent } from "./api.js";
import { h } from "./ui.js";
import { renderHome } from "./home.js";
import { renderPlace } from "./place.js";
import { placeById } from "./places.js";
import { renderKanjiMenu, renderKanjiRound } from "./kanji.js";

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

let eva = null;
const fallbackMe = { stars: 0, owned: [], outfit: [], unicornName: null };

// Route → [place id for the background, render function]. A render function may be async.
//   #/kanji/quiz          the kanji quiz menu (levels and flowers)
//   #/kanji/quiz/<which>  a round: a level number, "missed" or "all"
function route(hash) {
  const [name, game, which] = hash.replace(/^#\/?/, "").split("/");
  if (name === "kanji" && game === "quiz") {
    return ["kanji", which ? ctx => renderKanjiRound(which, ctx) : renderKanjiMenu];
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
