// A place's menu: its games on the place's own background, in the learning-screen layout.
import { h, svg, ICONS, character, starCount, evaBubble, learnLayout } from "./ui.js";

function gameTile(game, comingSoon) {
  const ready = Boolean(game.href);
  const inner = [
    h("span", { class: `badge ${game.place}`, lang: game.ja ? "ja" : null, "aria-hidden": "true" }, game.badge()),
    h("span", { class: "text" }, h("span", { class: "name" }, game.name), h("span", { class: "line" }, game.line)),
    ready ? svg(ICONS.go, "go") : h("span", { class: "chip" }, comingSoon),
  ];
  return ready
    ? h("a", { class: "game tap", href: game.href }, inner)
    : h("div", { class: "game soon", "aria-disabled": "true" }, inner);
}

export function renderPlace(place, { me, eva }) {
  return learnLayout({
    title: place.name,
    right: starCount(me.stars),
    main: [
      h("h2", {}, "Pick a game"),
      h("div", { class: "games" },
        place.games.map(g => gameTile({ ...g, place: place.id }, eva.comingSoon))),
      h("div", { class: "place-scene", "aria-hidden": "true" },
        h("div", { class: "hill" }),
        place.id === "stable"
          ? character("unicorn", "scene-unicorn")
          : character("bunny", "scene-bunny")),
    ],
    side: [evaBubble(eva.places[place.id]), character("eva", "eva", "Eva the helper robot")],
  });
}
