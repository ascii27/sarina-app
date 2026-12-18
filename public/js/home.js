// Home: the unicorn world (design/screens/Main.dc.html).
import { h, svg, ICONS, character, starCount, evaBubble } from "./ui.js";
import { soundOn, setSound } from "./sound.js";
import { PLACES } from "./places.js";
import { getMath } from "./api.js";

function greeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 12) return "Good morning, Sarina";
  if (hour < 17) return "Good afternoon, Sarina";
  return "Good evening, Sarina";
}

const RAINBOW = `<svg viewBox="0 0 700 350" fill="none" stroke-width="22">
<path d="M22 350 A328 328 0 0 1 678 350" stroke="#F2766B"/>
<path d="M44 350 A306 306 0 0 1 656 350" stroke="#F7A65A"/>
<path d="M66 350 A284 284 0 0 1 634 350" stroke="#F9D65C"/>
<path d="M88 350 A262 262 0 0 1 612 350" stroke="#7ED49A"/>
<path d="M110 350 A240 240 0 0 1 590 350" stroke="#6DB7F2"/>
<path d="M132 350 A218 218 0 0 1 568 350" stroke="#9B86E8"/>
</svg>`;

const cloud = (left, top, width, height) =>
  h("div", { class: "cloud", "aria-hidden": "true",
    style: `left:${left}px;top:${top}px;width:${width}px;height:${height}px;border-radius:${height / 2}px` });

// What Eva offers on Home: today's warm-up once she has learned a trick (the first trick before
// that), and Kanji Garden once the warm-up is done.
async function evaOffer(lines) {
  const meadow = await getMath().catch(() => null);
  if (!meadow) return [lines.hello, lines.button, `#/${lines.buttonTo}`];
  if (!meadow.learned.length) return [lines.firstTrick, lines.firstTrickButton, "#/math/trick/1"];
  if (!meadow.warmupDoneToday) return [lines.warmup, lines.warmupButton, "#/math/warmup"];
  return [lines.warmupDone, lines.button, `#/${lines.buttonTo}`];
}

// Sound on or off, kept on this device. Turning it on plays a little chime so she hears it work.
function soundToggle() {
  const btn = h("button", { class: "btn sound-toggle", "data-sound": "none", onclick: () => {
    setSound(!soundOn());
    draw();
  } });
  const draw = () => {
    const on = soundOn();
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", on ? "Sound is on" : "Sound is off");
    btn.replaceChildren(svg(on ? ICONS.soundOn : ICONS.soundOff), on ? "Sound on" : "Sound off");
  };
  draw();
  return btn;
}

export async function renderHome({ me, eva }) {
  const [hello, button, href] = await evaOffer(eva.home);
  return h("div", { class: "screen home" },
    cloud(90, 150, 150, 46), cloud(130, 128, 80, 50), cloud(700, 120, 120, 38),
    svg(RAINBOW, "rainbow"),
    h("div", { class: "hill back", "aria-hidden": "true" }),
    h("div", { class: "hill front", "aria-hidden": "true" }),

    h("header", { class: "top" },
      h("div", {},
        h("h1", {}, greeting()),
        h("p", {}, "Your unicorn is ready. Where shall we go today?")),
      h("div", { class: "top-right" }, soundToggle(), starCount(me.stars))),

    character("eva", "eva", "Eva the helper robot"),
    evaBubble(hello, h("a", { class: "btn primary", href }, button)),
    character("unicorn", "unicorn", me.unicornName ? `${me.unicornName} the unicorn` : "Sarina's unicorn"),
    character("bunny", "bunny", "A bunny friend"),

    h("nav", { class: "places", "aria-label": "Places to visit" },
      PLACES.map(p => h("a", { class: "place-card tap", href: `#/${p.id}` },
        h("span", { class: `badge ${p.id}`, lang: p.ja ? "ja" : null, "aria-hidden": "true" }, p.badge()),
        h("span", { class: "name" }, p.name),
        h("span", { class: "line" }, p.line)))));
}
