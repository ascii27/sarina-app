// The picture on top of a story (design/screens/StoryTime.dc.html): sky, an optional rainbow, a hill,
// an optional stream and bridge, and the story's characters and things standing on the hill.
// Each story's `picture` in data/stories.json says what to draw:
//   { sky: "day" | "evening" | "night", rainbow?, stream?, bridge?, items: [{ draw, x }] }
// `draw` is a character (bunny, unicorn, fairy, elf: the drawings in design/characters) or one of the
// THINGS below; `x` is how far from the left it stands, in px of a 640px wide picture.
import { h, svg } from "./ui.js";

const INK = "#35255A";
const line = `stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"`;

const RAINBOW = `<svg viewBox="0 0 400 200" fill="none" stroke-width="13">
<path d="M14 200 A186 186 0 0 1 386 200" stroke="#F2766B"/><path d="M27 200 A173 173 0 0 1 373 200" stroke="#F7A65A"/>
<path d="M40 200 A160 160 0 0 1 360 200" stroke="#F9D65C"/><path d="M53 200 A147 147 0 0 1 347 200" stroke="#7ED49A"/>
<path d="M66 200 A134 134 0 0 1 334 200" stroke="#6DB7F2"/><path d="M79 200 A121 121 0 0 1 321 200" stroke="#9B86E8"/></svg>`;

// Small drawings in the same style as the characters: flat fills, ink outline, round shapes.
// [svg markup, width, height] (height in px as drawn on the hill)
const THINGS = {
  flowers: [`<svg viewBox="0 0 60 50" ${line}><path d="M14 48V28M30 48V18M46 48V30" fill="none" stroke="#35255A"/>
<circle cx="14" cy="24" r="7" fill="#9B86E8"/><circle cx="30" cy="14" r="8" fill="#F08BB4"/><circle cx="46" cy="26" r="7" fill="#9B86E8"/>
<circle cx="14" cy="24" r="2.5" fill="#FFF3C9" stroke="none"/><circle cx="30" cy="14" r="3" fill="#FFF3C9" stroke="none"/><circle cx="46" cy="26" r="2.5" fill="#FFF3C9" stroke="none"/></svg>`, 60, 50],
  mushroom: [`<svg viewBox="0 0 60 56" ${line}><rect x="22" y="26" width="16" height="26" rx="6" fill="#FFFDF8"/>
<path d="M4 30C4 14 16 4 30 4s26 10 26 26z" fill="#F2766B"/><circle cx="20" cy="18" r="4" fill="#FFFDF8" stroke="none"/><circle cx="38" cy="14" r="3.5" fill="#FFFDF8" stroke="none"/><circle cx="44" cy="24" r="3" fill="#FFFDF8" stroke="none"/></svg>`, 60, 56],
  tree: [`<svg viewBox="0 0 120 150" ${line}><path d="M48 150V96h24v54z" fill="#F7A65A"/><ellipse cx="60" cy="122" rx="7" ry="10" fill="#35255A" stroke="none"/>
<path d="M60 100C20 104 4 80 14 58 4 34 26 10 50 16 64 0 96 6 100 30c18 12 14 46-6 56-8 14-22 16-34 14z" fill="#7ED49A"/></svg>`, 110, 138],
  cart: [`<svg viewBox="0 0 110 70" ${line}><circle cx="28" cy="16" r="8" fill="#F2766B"/><circle cx="46" cy="12" r="8" fill="#F2766B"/><circle cx="64" cy="16" r="8" fill="#7ED49A"/><circle cx="80" cy="14" r="7" fill="#F2766B"/>
<rect x="8" y="16" width="86" height="30" rx="8" fill="#F7A65A"/><path d="M94 30h14" fill="none"/>
<circle cx="28" cy="54" r="12" fill="#FFFDF8"/><circle cx="76" cy="54" r="12" fill="#FFFDF8"/><circle cx="28" cy="54" r="3" fill="#35255A" stroke="none"/><circle cx="76" cy="54" r="3" fill="#35255A" stroke="none"/></svg>`, 104, 66],
  blanket: [`<svg viewBox="0 0 170 50" ${line}><path d="M10 34l20-20h120l12 20z" fill="#F8B6CF"/><path d="M50 14l-10 20M90 14v20M130 14l10 20" fill="none" stroke-width="2.5"/>
<rect x="56" y="2" width="40" height="22" rx="6" fill="#F7A65A"/><path d="M64 4c0-8 24-8 24 0" fill="none"/>
<circle cx="116" cy="20" r="6" fill="#F2766B"/><circle cx="128" cy="22" r="5" fill="#F9D65C"/><circle cx="36" cy="24" r="5" fill="#6DB7F2"/></svg>`, 170, 50],
  sprout: [`<svg viewBox="0 0 50 50" ${line}><path d="M6 46h38" fill="none" stroke="#35255A"/><path d="M25 46V22" fill="none"/>
<path d="M25 26C14 26 8 18 8 10c10 0 17 6 17 16zM25 22c0-10 7-16 17-16 0 8-6 16-17 16z" fill="#7ED49A"/></svg>`, 46, 46],
  carrot: [`<svg viewBox="0 0 60 70" ${line}><path d="M30 6c-6 0-6 10 0 14 6-4 6-14 0-14zM30 18c-10-8-20-4-20 2 8 2 14 2 20-2zM30 18c10-8 20-4 20 2-8 2-14 2-20-2z" fill="#7ED49A"/>
<path d="M18 22h24c0 18-6 34-12 44-6-10-12-26-12-44z" fill="#F7A65A"/><path d="M22 34h6M26 46h5" fill="none" stroke-width="2.5"/></svg>`, 50, 60],
};

// Willow Stream runs down the hill, with stepping stones or the rainbow bridge across it.
const STREAM = `<svg viewBox="0 0 220 70" ${line}><path d="M96 0c-6 14 10 22-4 36-10 10-30 18-40 34h120c-6-18-26-24-30-36-6-16 8-22 2-34z" fill="#6DB7F2"/>
<path d="M104 16c4 4 2 8-2 12M126 46c6 4 12 6 16 10" fill="none" stroke="#FFFDF8" stroke-width="3"/>`;
const STONES = `<ellipse cx="96" cy="26" rx="9" ry="5" fill="#F1EEF6"/><ellipse cx="114" cy="40" rx="10" ry="5.5" fill="#F1EEF6"/><ellipse cx="94" cy="54" rx="11" ry="6" fill="#F1EEF6"/>`;
const BRIDGE = ["#F2766B", "#F7A65A", "#F9D65C", "#7ED49A", "#6DB7F2", "#9B86E8"]
  .map((c, i) => `<rect x="${44 + i * 22}" y="34" width="22" height="14" fill="${c}" stroke="none"/>`).join("") +
  `<rect x="44" y="34" width="132" height="14" rx="4" fill="none"/><path d="M50 34v-12M170 34v-12M50 22h120" fill="none"/>`;

// Things in the sky, placed from the top.
const SKY_THINGS = {
  moon: x => h("div", { class: "pic-moon", style: `left:${x}px` }),
  stars: () => svg(`<svg viewBox="0 0 640 120">${[[60, 30], [150, 70], [230, 24], [330, 56], [420, 20], [470, 84], [620, 40], [100, 100]]
    .map(([cx, cy], i) => `<path d="M${cx} ${cy - 8}l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z" fill="#FFCF4A"
      ${i % 2 ? "" : `stroke="${INK}" stroke-width="1.5"`}/>`).join("")}</svg>`, "pic-stars"),
};

const CHARACTER = { bunny: [72, 90], fairy: [74, 86], elf: [74, 86], unicorn: [120, 105] };

// The picture, 640 x `height` px. Things stand on the hill, which is lower toward the edges.
export function storyPicture(picture, { height = 170 } = {}) {
  const pic = h("div", { class: `story-pic sky-${picture.sky || "day"}`, style: `height:${height}px`, "aria-hidden": "true" });
  if (picture.rainbow) pic.append(svg(RAINBOW, "pic-rainbow"));
  for (const item of picture.items) if (SKY_THINGS[item.draw]) pic.append(SKY_THINGS[item.draw](item.x));
  pic.append(h("div", { class: "pic-hill" }));
  if (picture.stream) pic.append(svg(picture.bridge ? STREAM + BRIDGE + "</svg>" : STREAM + STONES + "</svg>", "pic-stream"));
  for (const { draw, x } of picture.items) {
    if (SKY_THINGS[draw]) continue;
    let el, w;
    if (CHARACTER[draw]) {
      const [cw, ch] = CHARACTER[draw];
      w = cw;
      el = h("img", { src: `/img/${draw}.svg`, alt: "", draggable: "false", style: `width:${cw}px;height:${ch}px` });
    } else if (THINGS[draw]) {
      const [markup, tw, th] = THINGS[draw];
      w = tw;
      el = svg(markup);
      el.setAttribute("style", `width:${tw}px;height:${th}px`);
    } else continue;
    // The hill is an ellipse: things near the edges stand a little lower.
    const mid = x + w / 2 - 320;
    const drop = Math.round((mid / 320) ** 2 * 18);
    el.classList.add("pic-thing");
    el.style.left = `${x}px`;
    el.style.bottom = `${12 - drop}px`;
    pic.append(el);
  }
  return pic;
}
