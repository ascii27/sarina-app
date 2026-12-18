// The sound effects in public/js/sound.js: gentle enough for a child, and wired to sounds that exist.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const load = () => import(path.join(__dirname, "..", "public", "js", "sound.js"));

// A stand-in for the browser's AudioContext that records what was played.
function fakeAudio() {
  const played = [];
  const param = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  class AC {
    constructor() { this.currentTime = 0; this.state = "running"; this.destination = {}; }
    createOscillator() {
      const o = { type: "", frequency: param(), connect: g => g, start() { played.push(o.type); }, stop() {} };
      return o;
    }
    createGain() { return { gain: param(), connect: d => d }; }
    resume() { return Promise.resolve(); }
  }
  return { AC, played };
}

function fakeStorage() {
  const m = new Map();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}

test("every sound is short, quiet and soft", async () => {
  const { SOUNDS } = await load();
  for (const [name, make] of Object.entries(SOUNDS)) {
    const notes = make(name === "key" ? "5" : undefined);
    assert.ok(notes.length > 0, name);
    for (const n of notes) {
      assert.ok(n.f >= 200 && n.f <= 2500, `${name}: pitch ${n.f} Hz`);
      assert.ok(!n.slide || (n.slide >= 200 && n.slide <= 2500), `${name}: slide`);
      assert.ok(n.d > 0 && n.d <= 0.6, `${name}: note length`);
      assert.ok((n.vol ?? 0.15) <= 0.22, `${name}: volume`);
      assert.ok(["sine", "triangle", undefined].includes(n.wave), `${name}: no buzzy waves`);
    }
    const end = Math.max(...notes.map(n => n.at + n.d));
    assert.ok(end <= 1.2, `${name} lasts ${end}s`);
  }
});

test("each number key has its own note", async () => {
  const { SOUNDS } = await load();
  const notes = "0123456789".split("").map(d => SOUNDS.key(d)[0].f);
  assert.equal(new Set(notes).size, 10);
});

test("play: silent without Web Audio, plays notes with it, and respects the sound switch", async () => {
  const { play, soundOn, setSound, SOUNDS } = await load();
  const saved = { AudioContext: globalThis.AudioContext, localStorage: globalThis.localStorage };
  try {
    delete globalThis.AudioContext;
    assert.doesNotThrow(() => play("right"));

    globalThis.localStorage = fakeStorage();
    const { AC, played } = fakeAudio();
    globalThis.AudioContext = AC;
    assert.equal(soundOn(), true, "sound is on by default");
    play("right");
    assert.equal(played.length, SOUNDS.right().length);

    setSound(false);
    assert.equal(soundOn(), false);
    played.length = 0;
    play("right"); play("tap");
    assert.equal(played.length, 0, "no sound when it is off");

    setSound(true);
    assert.ok(played.length > 0, "turning sound on plays a chime");
    played.length = 0;
    play("no-such-sound");
    assert.equal(played.length, 0);
  } finally {
    if (saved.AudioContext) globalThis.AudioContext = saved.AudioContext; else delete globalThis.AudioContext;
    if (saved.localStorage) globalThis.localStorage = saved.localStorage; else delete globalThis.localStorage;
  }
});

test("screens only use sounds that exist", async () => {
  const { SOUNDS } = await load();
  const dir = path.join(__dirname, "..", "public", "js");
  const used = new Set();
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".js") && f !== "sound.js")) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    for (const m of src.matchAll(/\b(?:play|sound)\("([a-z]+)"/g)) used.add(m[1]);
    for (const m of src.matchAll(/"data-sound": "([a-z]+)"/g)) if (m[1] !== "none") used.add(m[1]);
  }
  assert.ok(used.size >= 6, `found ${[...used]}`);
  for (const name of used) assert.ok(SOUNDS[name], `missing sound "${name}"`);
});
