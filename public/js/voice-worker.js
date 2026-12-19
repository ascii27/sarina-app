// Eva's voice, made in a worker so the screen never freezes: kokoro-js (Apache-2.0) runs the
// Kokoro-82M model in WebAssembly. The model (q8, about 92 MB) is downloaded once; the browser keeps it.
//
// Messages in:   { type: "load", voice }   { type: "say", id, text }
// Messages out:  { type: "stage", stage }  how far loading got ("import", "model")
//                { type: "progress", progress }  0 to 100 while the model downloads
//                { type: "ready", loadMs }
//                { type: "clip", id, wav (ArrayBuffer), ms }
//                { type: "error", id?, message }
const KOKORO = "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";

// Hide WebGPU. transformers.js (inside kokoro-js) treats WebGPU as available whenever navigator.gpu
// exists and then touches it even when it runs on WASM. In Safari (WebGPU on by default since
// Safari 26) that path breaks or stalls, so the worker pretends there is no GPU and stays on WASM.
function hideWebGpu() {
  for (let o = self.navigator; o; o = Object.getPrototypeOf(o)) {
    if (Object.getOwnPropertyDescriptor(o, "gpu")) { try { delete o.gpu; } catch { /* not deletable */ } }
  }
  if ("gpu" in self.navigator) {
    try { Object.defineProperty(self.navigator, "gpu", { value: undefined, configurable: true }); } catch { /* keep going */ }
  }
}
hideWebGpu();

// Anything that goes wrong in here reaches the app (and the server log), instead of a silent stall.
const report = message => postMessage({ type: "error", message: String(message).slice(0, 200) });
self.addEventListener("error", e => report(e.message || "worker error"));
self.addEventListener("unhandledrejection", e => report(e.reason?.message || e.reason || "worker rejection"));
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";

let tts = null, voice = "af_heart";

async function load(v) {
  voice = v || voice;
  const t0 = performance.now();
  postMessage({ type: "stage", stage: "import" });
  const { KokoroTTS, env } = await import(KOKORO);
  // One WASM thread, no extra proxy worker: Safari isn't cross-origin isolated, and this is the
  // plainest path that runs everywhere.
  const wasm = env?.backends?.onnx?.wasm;
  if (wasm) { wasm.numThreads = 1; wasm.proxy = false; }
  postMessage({ type: "stage", stage: "model" });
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
