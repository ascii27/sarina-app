// Eva's speaking voice for the Spelling bee: the Kokoro voice (made on the iPad by voice-worker.js),
// with the iPad's own voice (speechSynthesis) as a fallback.
//
//   setVoice("af_heart")  which Kokoro voice (from data/spelling.json)
//   prepare(texts)        make these clips in the background, in order
//   speak(text)           say it now (this clip jumps the queue); resolves when she has heard it
//   unlock()              call from a tap before the first speak, so the iPad lets sound play later
//   useIpadVoice()        switch to the iPad's voice for this visit
//   voiceState(), onVoiceChange(fn)   { engine: "kokoro" | "ipad", phase: "idle" | "loading" | "ready", progress }
//
// Clips are kept in the browser's Cache API, so each word is made only once on a device. The model
// is only downloaded when a clip isn't in the cache yet. If the model can't load (an error, no word from
// the worker for STALL_TIMEOUT, or longer than LOAD_TIMEOUT), or a clip fails or takes longer than
// CLIP_TIMEOUT, the iPad's voice says it instead.
// The voice plays even when the sound effects are off: the game can't be played without it.

const CACHE = "eva-voice-v1";
const LOAD_TIMEOUT = 180_000;
// While loading, the worker sends progress all the time; this long without a word means it is stuck.
const STALL_TIMEOUT = 40_000;
const CLIP_TIMEOUT = 25_000;

// `made` counts clips that are ready, so screens can redraw which words can be heard right away.
const state = { engine: "kokoro", phase: "idle", progress: 0, made: 0 };
const listeners = new Set();
const set = patch => { Object.assign(state, patch); for (const fn of listeners) fn({ ...state }); };

export const voiceState = () => ({ ...state });
export function onVoiceChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

let voice = "af_heart";
export function setVoice(name) { if (name && name !== voice) { voice = name; clips.clear(); } }

// ---------- How it went on this device (logged by the server, for measuring on the iPad) ----------
const stats = { loadMs: null, times: [] };
const device = () => ({ isolated: Boolean(globalThis.crossOriginIsolated), cores: navigator.hardwareConcurrency || null });
function report(body) {
  fetch("/api/voice/stats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => {});
}

// ---------- Clips: memory, then the Cache API, then the worker ----------
const clips = new Map(); // key -> { text, promise, resolve, blob, batch, order }
// Clips waiting for the worker. The newest prepare() goes first (the screen she is on now), in its own
// order; speak() jumps ahead of everything.
const queue = [];
let batch = 0;
let worker = null, busy = null, loadTimer = null, stallTimer = null, stage = "start", nextId = 1;

// Restarted on every message from the worker while the model loads.
function watch() {
  clearTimeout(stallTimer);
  if (state.phase === "loading") stallTimer = setTimeout(() => fail(new Error(`stalled at ${stage}`)), STALL_TIMEOUT);
}

const keyOf = text => `${voice}|${text}`;
const cacheUrl = text => `${location.origin}/eva-voice/${voice}/${encodeURIComponent(text)}`;

async function fromCache(text) {
  try {
    if (!globalThis.caches) return null;
    const hit = await (await caches.open(CACHE)).match(cacheUrl(text));
    return hit ? await hit.blob() : null;
  } catch { return null; }
}
async function toCache(text, blob) {
  try {
    if (globalThis.caches) await (await caches.open(CACHE)).put(cacheUrl(text), new Response(blob, { headers: { "Content-Type": "audio/wav" } }));
  } catch { /* full or private mode: it is made again next time */ }
}

function entryFor(text) {
  const key = keyOf(text);
  let e = clips.get(key);
  if (e) return e;
  let resolve;
  e = { text, id: nextId++, promise: new Promise(r => { resolve = r; }), blob: null, batch, order: 0 };
  e.resolve = blob => {
    e.blob = blob; resolve(blob);
    if (blob) set({ made: state.made + 1 });
  };
  clips.set(key, e);
  fromCache(text).then(blob => {
    if (blob) e.resolve(blob);
    else { queue.push(e); pump(); }
  });
  return e;
}

function startWorker() {
  set({ phase: "loading", progress: 0 });
  try {
    worker = new Worker("/js/voice-worker.js", { type: "module" });
  } catch (err) { fail(err); return; }
  worker.onmessage = ({ data }) => {
    watch();
    if (data.type === "stage") stage = data.stage;
    else if (data.type === "progress") { stage = "download"; set({ progress: data.progress }); }
    else if (data.type === "ready") {
      clearTimeout(loadTimer); clearTimeout(stallTimer);
      stats.loadMs = data.loadMs;
      stage = "ready";
      set({ phase: "ready", progress: 100 });
      pump();
    } else if (data.type === "clip") {
      const e = busy; busy = null;
      if (e && e.id === data.id) {
        const blob = new Blob([data.wav], { type: "audio/wav" });
        e.resolve(blob);
        toCache(e.text, blob);
        // Report the first clip (with warm-up), then the average of the next three.
        stats.times.push(data.ms);
        const t = stats.times;
        if (t.length === 1) report({ engine: "kokoro", loadMs: stats.loadMs, genMs: t[0], clips: 1, ...device() });
        if (t.length === 4) report({ engine: "kokoro", loadMs: stats.loadMs, genMs: (t[1] + t[2] + t[3]) / 3, clips: 4, ...device() });
      }
      pump();
    } else if (data.type === "error") {
      if (data.id == null) { fail(new Error(`${stage}: ${data.message}`)); return; }
      // A clip that can't be made means the voice doesn't work on this device: use the iPad's.
      fail(new Error(`clip: ${data.message}`));
    }
  };
  worker.onerror = ev => { ev.preventDefault?.(); fail(new Error(ev.message || "worker failed")); };
  loadTimer = setTimeout(() => fail(new Error(`took too long to load (${stage})`)), LOAD_TIMEOUT);
  watch();
  worker.postMessage({ type: "load", voice });
}

function pump() {
  if (state.engine === "ipad") { while (queue.length) queue.shift().resolve(null); return; }
  if (!queue.length) return;
  if (!worker) { startWorker(); return; }
  if (state.phase !== "ready" || busy) return;
  let best = 0;
  queue.forEach((e, i) => {
    const b = queue[best];
    if (e.batch > b.batch || (e.batch === b.batch && e.order < b.order)) best = i;
  });
  busy = queue.splice(best, 1)[0];
  worker.postMessage({ type: "say", id: busy.id, text: busy.text });
}

// Kokoro can't be used: the iPad's voice says everything from now on (clips already made still play).
function fail(err) {
  clearTimeout(loadTimer); clearTimeout(stallTimer);
  if (state.engine === "ipad") return;
  set({ engine: "ipad", phase: "ready" });
  worker?.terminate(); worker = null;
  busy?.resolve(null); busy = null;
  pump();
  report({ engine: "ipad", error: String(err?.message || err), ...device() });
}

export function useIpadVoice() { fail(new Error("chose the iPad voice")); }

// Make clips in the background, in this order, ahead of anything prepared before.
export function prepare(texts) {
  if (state.engine === "ipad") return;
  batch++;
  texts.forEach((t, i) => Object.assign(entryFor(t), { batch, order: i }));
}

// Is this clip made already (so it plays at once)?
export const clipReady = text => Boolean(clips.get(keyOf(text))?.blob);

// ---------- Playing ----------
let player = null;
const audioEl = () => (player ??= Object.assign(new Audio(), { preload: "auto" }));

// A tiny silent WAV, played from a tap so the iPad allows the voice to play later without one.
function silentWav() {
  const n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
let unlocked = false;
export function unlock() {
  if (unlocked) return;
  unlocked = true;
  const el = audioEl();
  el.src = silentWav();
  el.play().catch(() => { unlocked = false; });
  try { globalThis.speechSynthesis?.speak(new SpeechSynthesisUtterance("")); } catch { /* no speech */ }
}

let speaking = 0;
let lastUrl = null;

export function stop() {
  speaking++;
  player?.pause();
  try { globalThis.speechSynthesis?.cancel(); } catch { /* no speech */ }
}

function playBlob(blob, ticket) {
  return new Promise(resolve => {
    if (ticket !== speaking) return resolve();
    const el = audioEl();
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(blob);
    el.onended = el.onerror = () => resolve();
    el.src = lastUrl;
    el.play().catch(() => resolve(false));
  });
}

function englishVoice() {
  const all = globalThis.speechSynthesis?.getVoices?.() || [];
  const us = all.filter(v => /^en[-_]US/i.test(v.lang));
  return us.find(v => /samantha/i.test(v.name)) || us.find(v => v.localService) || us[0] || all.find(v => /^en/i.test(v.lang)) || null;
}

function speakIpad(text, ticket) {
  return new Promise(resolve => {
    const synth = globalThis.speechSynthesis;
    if (!synth || ticket !== speaking) return resolve();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = 0.85;
    const v = englishVoice();
    if (v) u.voice = v;
    const done = () => { clearTimeout(safety); resolve(); };
    const safety = setTimeout(done, 12_000);
    u.onend = u.onerror = done;
    synth.speak(u);
  });
}

// Say it now. Waits for the clip while the voice is getting ready; plays nothing if another speak()
// or stop() came after this one.
export async function speak(text) {
  const ticket = ++speaking;
  player?.pause();
  if (state.engine === "ipad") {
    const blob = clips.get(keyOf(text))?.blob;
    return blob ? playBlob(blob, ticket) : speakIpad(text, ticket);
  }
  const e = entryFor(text);
  Object.assign(e, { batch: ++batch, order: 0 });
  let blob = e.blob;
  if (!blob) {
    // While the model loads, wait (Eva shows "getting my voice ready"); a clip that's slow to make
    // falls back to the iPad voice.
    const timeout = new Promise(r => {
      const tick = () => state.phase === "loading" ? setTimeout(tick, 500) : setTimeout(() => r(null), CLIP_TIMEOUT);
      tick();
    });
    blob = await Promise.race([e.promise, timeout]);
  }
  if (ticket !== speaking) return;
  if (blob && (await playBlob(blob, ticket)) !== false) return;
  return speakIpad(text, ticket);
}
