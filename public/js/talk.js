// Eva reads her words out loud when Sarina taps her, with the iPad's own voice (speechSynthesis).
//
//   talkingEva(getText, cls)  Eva as a button: a tap reads getText() (tap again to stop)
//   speak(text)               read text now (stops anything she was saying)
//   stopTalking()             stop
//   spoken(text)              text as it should be read: "47 + 9 = ?" → "47 plus 9 equals what?"
//
// Speaking is something she asks for with a tap, so it plays even when the sound effects are off.
// Going to another screen stops her.
import { h, character } from "./ui.js";

const SAY = [
  [/\s*\+\s*/g, " plus "],
  [/\s*[−–]\s*(?=\d|\?)/g, " minus "],
  [/\s*×\s*/g, " times "],
  [/\s*÷\s*/g, " divided by "],
  [/\s*=\s*\?/g, " equals what?"],
  [/\s*=\s*/g, " equals "],
  [/(^|\s)\?(?=\s|$|[.,!])/g, "$1what"],
];

export function spoken(text) {
  let s = String(text ?? "");
  for (const [re, to] of SAY) s = s.replace(re, to);
  return s.replace(/\s+/g, " ").replace(/([?!.])\s*\./g, "$1").trim();
}

const synth = () => globalThis.speechSynthesis;
let voice = null;

// A clear English voice: the iPad's Samantha if it is there, else any US or other English voice.
function pickVoice() {
  const list = synth()?.getVoices?.() || [];
  const en = list.filter(v => /^en[-_]/i.test(v.lang));
  return en.find(v => /samantha/i.test(v.name)) || en.find(v => /en[-_]US/i.test(v.lang) && v.localService)
    || en.find(v => /en[-_]US/i.test(v.lang)) || en[0] || null;
}

let current = null; // { el, utterance }

export function stopTalking() {
  if (current) { current.el?.classList.remove("talking"); current = null; }
  synth()?.cancel?.();
}

// Resolves when she has finished (or was stopped). `el` gets the "talking" class meanwhile.
export function speak(text, el) {
  const s = synth();
  const words = spoken(text);
  stopTalking();
  if (!s || !globalThis.SpeechSynthesisUtterance || !words) return Promise.resolve(false);
  voice ||= pickVoice();
  const u = new SpeechSynthesisUtterance(words);
  if (voice) u.voice = voice;
  u.lang = voice?.lang || "en-US";
  u.rate = 0.92; // a little slower, for a 3rd grader
  u.pitch = 1.15;
  const me = { el, utterance: u };
  current = me;
  el?.classList.add("talking");
  return new Promise(resolve => {
    const end = () => {
      if (current === me) { el?.classList.remove("talking"); current = null; }
      resolve(true);
    };
    u.onend = end;
    u.onerror = end;
    s.speak(u);
  });
}

// Eva as a big tap target with a little speaker on her: tap to hear her, tap again to stop.
export function talkingEva(getText, cls = "eva") {
  const btn = h("button", { class: `eva-talk ${cls}`, type: "button", "data-sound": "none",
    "aria-label": "Tap Eva to hear her" },
    character("eva", "eva-img", ""),
    h("span", { class: "speaker", "aria-hidden": "true", html:
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>` }));
  btn.addEventListener("click", () => {
    if (current?.el === btn) { stopTalking(); return; }
    speak(typeof getText === "function" ? getText() : getText, btn);
  });
  return btn;
}

globalThis.speechSynthesis?.addEventListener?.("voiceschanged", () => { voice = pickVoice(); });
// Only when Eva is the one talking: other screens (the Spelling bee) use the same voice.
globalThis.addEventListener?.("hashchange", () => { if (current) stopTalking(); });
