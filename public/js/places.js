// The four places in the unicorn world and the games in each.
// A game with `href` is ready; one without shows "Coming soon" until its ticket is built.
import { ICONS, svg } from "./ui.js";

export const PLACES = [
  {
    id: "math", name: "Math Meadow", line: "Number tricks, then speedy tricks",
    badge: () => "8+5",
    games: [
      { name: "Trick lessons", line: "See a trick, then try it with Eva", badge: () => "8+6" },
      { name: "Speedy tricks", line: "Practise your tricks until they are quick", badge: () => "×9" },
    ],
  },
  {
    id: "kanji", name: "Kanji Garden", line: "Find the kanji that fits",
    badge: () => "星", ja: true,
    games: [
      { name: "Kanji quiz", line: "Pick the kanji that fits the sentence", badge: () => "漢", ja: true, href: "#/kanji/quiz" },
    ],
  },
  {
    id: "story", name: "Story Cottage", line: "Short stories, words and spelling",
    badge: () => svg(ICONS.book),
    games: [
      { name: "Story time", line: "Read a story and answer questions", badge: () => svg(ICONS.book) },
      { name: "Word match", line: "Match each word to what it means", badge: () => "Aa" },
      { name: "Spelling bee", line: "Hear a word and spell it", badge: () => "abc" },
    ],
  },
  {
    id: "stable", name: "Unicorn Stable", line: "Spend stars on your unicorn",
    badge: () => svg(ICONS.stable),
    games: [
      { name: "Star shop", line: "Buy treats for your unicorn", badge: () => Object.assign(new Image(), { src: "/img/star.svg", alt: "" }) },
    ],
  },
];

export const placeById = id => PLACES.find(p => p.id === id);
