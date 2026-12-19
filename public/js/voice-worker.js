// Eva's voice, made in a worker so the screen never freezes: kokoro-js (Apache-2.0) runs the
// Kokoro-82M model in WebAssembly. The model (q8, about 92 MB) is downloaded once; the browser keeps it.
//
// Messages in:   { type: "load", voice }   { type: "say", id, text }
// Messages out:  { type: "progress", progress }  0 to 100 while the model downloads
//                { type: "ready", loadMs }
//                { type: "clip", id, wav (ArrayBuffer), ms }
//                { type: "error", id?, message }
const KOKORO = "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";

let tts = null, voice = "af_heart";

async function load(v) {
  voice = v || voice;
  const t0 = performance.now();
  const { KokoroTTS } = await import(KOKORO);
  const files = new Map();
  tts = await KokoroTTS.from_pretrained(MODEL, {
    dtype: "q8", device: "wasm",
    progress_callback: p => {
      if (p.status !== "progress" || !p.total) return;
      files.set(p.file, [p.loaded, p.total]);
      let loaded = 0, total = 0;
      for (const [l, t] of files.values()) { loaded += l; total += t; }
      postMessage({ type: "progress", progress: Math.round((loaded / total) * 100) });
    },
  });
  postMessage({ type: "ready", loadMs: performance.now() - t0 });
}

// One job at a time, in the order they come.
let chain = Promise.resolve();
onmessage = ({ data }) => {
  if (data.type === "load") {
    chain = chain.then(() => load(data.voice)).catch(e => postMessage({ type: "error", message: String(e?.message || e) }));
    return;
  }
  if (data.type === "say") {
    chain = chain.then(async () => {
      if (!tts) throw new Error("voice not loaded");
      const t0 = performance.now();
      const audio = await tts.generate(data.text, { voice });
      const wav = await audio.toBlob().arrayBuffer();
      postMessage({ type: "clip", id: data.id, wav, ms: performance.now() - t0 }, [wav]);
    }).catch(e => postMessage({ type: "error", id: data.id, message: String(e?.message || e) }));
  }
};
