// Eva's voice (public/js/talk.js): what she says out loud when Sarina taps her.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const load = () => import(path.join(__dirname, "..", "public", "js", "talk.js"));

test("sums are read the way she would say them", async () => {
  const { spoken } = await load();
  assert.equal(spoken("8 + 6 = ?"), "8 plus 6 equals what?");
  assert.equal(spoken("63 − 29 = 63 − 30 + 1 = 34"), "63 minus 29 equals 63 minus 30 plus 1 equals 34");
  assert.equal(spoken("9 × 23 = 230 − 23"), "9 times 23 equals 230 minus 23");
  assert.equal(spoken("480 ÷ 2 = 240"), "480 divided by 2 equals 240");
  assert.equal(spoken("8 + 6 = ?. 8 is close to 10."), "8 plus 6 equals what? 8 is close to 10.");
  assert.equal(spoken("Step 1: How many more does 7 need to make 10?"), "Step 1: How many more does 7 need to make 10?");
  assert.equal(spoken("Taking away 29? Take away 30, then give 1 back."), "Taking away 29? Take away 30, then give 1 back.");
});

test("speak reads the text with the iPad's voice, and stops the last one first", async () => {
  const said = [], cancelled = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.speechSynthesis = { speak: u => { said.push(u); }, cancel: () => cancelled.push(1), getVoices: () => [] };
  const { speak } = await load();
  const done = speak("10 × 23 = ?");
  assert.equal(said.length, 1);
  assert.equal(said[0].text, "10 times 23 equals what?");
  assert.ok(cancelled.length >= 1, "anything she was saying stops first");
  said[0].onend();
  assert.equal(await done, true);
  delete globalThis.speechSynthesis;
  delete globalThis.SpeechSynthesisUtterance;
});
