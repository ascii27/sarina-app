// Small building blocks shared by every screen.

// h("div", { class: "card", onclick }, child, "text", ...) builds an element.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElementNS(tag === "svg" || attrs.svg ? "http://www.w3.org/2000/svg" : "http://www.w3.org/1999/xhtml", tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "svg" || v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Inline SVG from markup we wrote ourselves (icons only, never user text).
export function svg(markup, cls) {
  const t = document.createElement("template");
  t.innerHTML = markup.trim();
  const el = t.content.firstElementChild;
  if (cls) el.setAttribute("class", cls);
  el.setAttribute("aria-hidden", "true");
  return el;
}

export const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M3 11l9-7 9 7v9H3zM9 20v-6h6v6"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="#35255A" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 6c-2-1.6-5-2-8-1.5v13c3-.5 6-.1 8 1.5 2-1.6 5-2 8-1.5v-13C17 4 14 4.4 12 6zM12 6v13"/></svg>`,
  stable: `<svg viewBox="0 0 24 24" fill="none" stroke="#35255A" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 11l9-7 9 7v9H3zM9 20v-6h6v6"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4zM17 9.5l5 5M22 9.5l-5 5"/></svg>`,
  go: `<svg viewBox="0 0 24 24" fill="none" stroke="#35255A" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M10 8l4 4-4 4"/></svg>`,
};

// A character drawing from public/img (the copies of design/characters).
export const character = (name, cls, label) =>
  h("img", { src: `/img/${name}.svg`, class: cls, alt: label || "", draggable: "false" });

export const starCount = n =>
  h("div", { class: "stars", role: "status", "aria-label": `${n} stars` },
    h("img", { src: "/img/star.svg", alt: "" }), h("b", {}, n), h("span", {}, "stars"));

export const homeButton = () =>
  h("a", { class: "btn", href: "#/home" }, svg(ICONS.home), "Home");

export function evaBubble(text, button) {
  return h("div", { class: "bubble" },
    h("p", {}, h("strong", {}, "Eva: "), text),
    button || null);
}

// The learning-screen layout from design/README.md: top bar, main card, side column with Eva.
export function learnLayout({ cls, place, title, right, main, side }) {
  return h("div", { class: `screen learn ${cls || ""}` },
    h("header", { class: "topbar" },
      h("div", { class: "left" }, homeButton()),
      h("div", { class: "title" }, place ? h("small", {}, place) : null, h("h1", {}, title)),
      h("div", { class: "right" }, right)),
    h("main", { class: "card main-card" }, main),
    h("aside", { class: "side" }, side));
}
