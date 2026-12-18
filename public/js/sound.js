// Cute sound effects, made with Web Audio (no sound files to load).
// Every sound is a short tune: a list of notes, each { f: Hz, at: seconds, d: seconds, wave?, vol?, slide? }.
// Soft sine and triangle waves only, all quiet: nothing harsh or buzzy for a young ear,
// and a miss is a gentle "boop", never a buzzer (Eva never says "wrong", and neither do the sounds).
//
//   play("tap")     any button or link (wired once in app.js, so new screens get it for free)
//   play("key", d)  a number-pad digit: each digit is its own note
//   play("right")   a right answer        play("step")   a right step box in "try it"
//   play("miss")    not quite, try again  play("reveal") the answer is shown
//   play("star")    stars earned          play("bloom")  a new flower in the garden
//   play("badge")   a trick's badge       play("done")   a round is finished
//   play("page")    next / back in a lesson
//
// Sound can be turned off on Home; the choice is kept on this device (localStorage).

// C major pentatonic, so any mix of notes sounds nice together.
const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760, C7: 2093, G4: 392, A4: 440, E4: 329.63, C4: 261.63 };
const DIGITS = [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6, N.D6, N.E6, N.G6, N.A6]; // 0 to 9

const sparkle = (start, notes, step = 0.07, d = 0.18, vol = 0.18) =>
  notes.map((f, i) => ({ f, at: start + i * step, d, vol }));

export const SOUNDS = {
  tap: () => [{ f: 620, at: 0, d: 0.08, vol: 0.16, slide: 900 }],
  key: digit => [{ f: DIGITS[Number(digit)] ?? N.C5, at: 0, d: 0.1, vol: 0.16 }],
  page: () => [{ f: N.G5, at: 0, d: 0.08, vol: 0.12 }, { f: N.C6, at: 0.06, d: 0.1, vol: 0.12 }],
  step: () => [{ f: N.E6, at: 0, d: 0.16, vol: 0.16 }, { f: N.A6, at: 0.07, d: 0.2, vol: 0.14 }],
  right: () => sparkle(0, [N.C6, N.E6, N.G6], 0.08, 0.22, 0.2).concat({ f: N.C7, at: 0.24, d: 0.35, vol: 0.14 }),
  miss: () => [
    { f: N.A4, at: 0, d: 0.16, vol: 0.2, wave: "triangle", slide: N.G4 },
    { f: N.G4, at: 0.16, d: 0.24, vol: 0.18, wave: "triangle", slide: N.E4 },
  ],
  reveal: () => [{ f: N.E5, at: 0, d: 0.25, vol: 0.14, wave: "triangle" }, { f: N.C5, at: 0.18, d: 0.35, vol: 0.12, wave: "triangle" }],
  star: () => sparkle(0, [N.G6, N.C7, N.G6, N.C7], 0.06, 0.12, 0.1),
  bloom: () => sparkle(0, [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6, N.C7], 0.05, 0.3, 0.14),
  badge: () => [
    ...sparkle(0, [N.G5, N.C6, N.E6], 0.11, 0.16, 0.2),
    { f: N.G6, at: 0.33, d: 0.5, vol: 0.2 },
    { f: N.C6, at: 0.33, d: 0.5, vol: 0.12, wave: "triangle" },
    ...sparkle(0.6, [N.C7, N.G6, N.C7], 0.07, 0.12, 0.08),
  ],
  done: () => [
    ...sparkle(0, [N.C5, N.E5, N.G5, N.C6], 0.12, 0.2, 0.18),
    { f: N.A5, at: 0.5, d: 0.16, vol: 0.18 },
    { f: N.C6, at: 0.62, d: 0.5, vol: 0.2 },
    { f: N.E5, at: 0.62, d: 0.5, vol: 0.1, wave: "triangle" },
  ],
};

const KEY = "sarina-sound";
const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export const soundOn = () => store()?.getItem(KEY) !== "off";
export function setSound(on) {
  store()?.setItem(KEY, on ? "on" : "off");
  if (on) play("right");
}

let ctx = null;
function audio() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try { ctx = new AC(); } catch { return null; }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

// Plays a sound by name. Quietly does nothing when sound is off or the browser has no Web Audio.
export function play(name, arg) {
  if (!soundOn() || !SOUNDS[name]) return;
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + 0.01;
  for (const n of SOUNDS[name](arg)) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const start = t0 + n.at, end = start + n.d;
    osc.type = n.wave || "sine";
    osc.frequency.setValueAtTime(n.f, start);
    if (n.slide) osc.frequency.exponentialRampToValueAtTime(n.slide, end);
    // A soft start and a bell-like fade, so nothing clicks.
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(n.vol ?? 0.15, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(ac.destination);
    osc.start(start);
    osc.stop(end + 0.02);
  }
}

// Plays the tap sound for every button and link. Screens that play their own sound for a press
// (number keys, answer choices) mark the element with data-sound="none" or another sound name.
export function wireTaps(root = document) {
  root.addEventListener("pointerdown", e => {
    const el = e.target.closest?.("button, a[href], .tap");
    if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return;
    const name = el.dataset.sound || "tap";
    if (name !== "none") play(name);
  }, { capture: true, passive: true });
  // iPad Safari only lets sound start after a full tap, so wake the audio on touchend and click too.
  for (const type of ["touchend", "click"]) root.addEventListener(type, () => { if (soundOn()) audio(); }, { capture: true, passive: true });
}

// A right answer: the chime, then a twinkle for stars and a flourish for a flower or badge.
export function cheer({ stars = 0, bloomed = false, badge = false } = {}) {
  play("right");
  if (stars) setTimeout(() => play("star"), 380);
  if (bloomed) setTimeout(() => play("bloom"), 700);
  if (badge) setTimeout(() => play("badge"), 700);
}
