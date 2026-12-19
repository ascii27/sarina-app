// Math Meadow: the number tricks. Each trick is taught in three stages:
//   1. See it   (#/math/trick/<id>/see)     Eva walks through one example with pictures.
//   2. Try it   (#/math/trick/<id>/try)     8 problems as steps with boxes to fill.
//   3. Speedy   (#/math/trick/<id>/speedy)  10 problems with the number pad, no steps.
// Plus the trick list (#/math/tricks), a trick's page (#/math/trick/<id>) and the daily warm-up
// (#/math/warmup). Designs: design/screens/MakingTens.dc.html and FactSprint.dc.html.
// The server makes the problems, checks answers, and decides stars and badges.
import { h, svg, starCount, evaBubble, learnLayout, homeButton } from "./ui.js";
import { getContent, getMath, getMathRound, getWarmup, postAnswer, postLessonSeen } from "./api.js";
import { play as sound, cheer } from "./sound.js";
import { picture, fitPicture } from "./math-pictures.js";
import { stepPicture, NUMBER_COLORS } from "./math-step-pictures.js";
import { chain, playChain, animatePicture, flyNumbers } from "./math-motion.js";
import { talkingEva, stopTalking } from "./talk.js";

const REPLAY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>`;
// Runs fn once el is on the page (a screen is built before app.js puts it there). Gives up after
// about a second: by then the screen was replaced before it was shown.
const onPage = (el, fn) => {
  let tries = 60;
  const go = () => el.isConnected ? fn() : --tries > 0 && requestAnimationFrame(go);
  requestAnimationFrame(go);
};
const TICK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const say = (template, vals) => template.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? "");
const pickOne = list => list[Math.floor(Math.random() * list.length)];
const newSession = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
// Eva: tap her and she reads what she is saying.
const eva = (text, cls = "eva") => talkingEva(text, cls);

// A badge for a trick: a rosette with a star and two ribbons (design/pictures/badge.svg).
export function medal(size = 44, earned = true) {
  const el = h("span", { class: `medal ${earned ? "" : "empty"}`, style: `width:${size}px;height:${size}px`, "aria-hidden": "true" });
  if (earned) {
    el.innerHTML = `<svg viewBox="0 0 48 48"><path d="M15 30l-5 15 7-3 4 6 4-13z" fill="#F08BB4" stroke="#35255A" stroke-width="2.6" stroke-linejoin="round"/><path d="M33 30l5 15-7-3-4 6-4-13z" fill="#9B86E8" stroke="#35255A" stroke-width="2.6" stroke-linejoin="round"/><circle cx="24" cy="21" r="16" fill="#F9D65C" stroke="#35255A" stroke-width="3"/><path d="M24 11.5l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4-5.7-3.1-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="#FFFDF8" stroke="#35255A" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  return el;
}

function offline(evaLines, retry, title = "Number tricks") {
  return learnLayout({
    place: "Math Meadow", title,
    main: h("p", { class: "lead" }, "Let's try again in a moment."),
    side: [evaBubble(evaLines.math.offline, h("button", { class: "btn primary", onclick: retry }, "Try again")), eva(evaLines.math.offline)],
  });
}

// The three stages as little marks: lesson seen, try-it done, badge.
const stageMarks = u => h("span", { class: "stage-marks", role: "img",
  "aria-label": `${u.seen ? "Seen" : "Not seen"}, ${u.learned ? "tried" : "not tried"}, ${u.badge ? "badge earned" : "no badge yet"}` },
  h("span", { class: `mark ${u.seen ? "on" : ""}` }), h("span", { class: `mark ${u.learned ? "on" : ""}` }),
  medal(34, u.badge));

// ---------- The trick list ----------

export async function renderTrickList({ me, eva: lines, refresh }) {
  let meadow;
  try { meadow = await getMath(); } catch { return offline(lines, refresh); }
  return learnLayout({
    cls: "math-tricks",
    place: "Math Meadow", title: "Number tricks",
    right: starCount(me.stars),
    main: [
      h("div", { class: "menu-head" },
        h("h2", {}, "Pick a trick"),
        h("span", { class: "badge-total" }, medal(30), `${meadow.badges} of ${meadow.units.length} badges`)),
      h("div", { class: "tricks" },
        meadow.units.map(u => h("a", { class: "trick tap", href: `#/math/trick/${u.id}` },
          h("span", { class: "num" }, u.id),
          h("span", { class: "text" }, h("span", { class: "name" }, u.name), h("span", { class: "line" }, u.example)),
          stageMarks(u)))),
    ],
    side: [evaBubble(lines.math.tricks, h("a", { class: "btn", href: "#/math/warmup" }, "Daily warm-up")), eva(lines.math.tricks)],
  });
}

// ---------- One trick: its three stages ----------

export async function renderTrickUnit(id, { me, eva: lines, refresh }) {
  let meadow;
  try { meadow = await getMath(); } catch { return offline(lines, refresh); }
  const u = meadow.units.find(x => x.id === id);
  if (!u) { location.hash = "#/math/tricks"; return h("div"); }
  const next = meadow.units.find(x => x.id === id + 1);
  const stage = (n, name, line, href, done) => h("a", { class: "game tap stage", href },
    h("span", { class: "badge math", "aria-hidden": "true" }, n),
    h("span", { class: "text" }, h("span", { class: "name" }, name), h("span", { class: "line" }, line)),
    done);
  const check = on => h("span", { class: `chip ${on ? "done" : ""}` }, on ? "Done" : "Not yet");
  const says = `${u.tip} ${u.badge ? lines.math.unitBadge : lines.math.unitNoBadge}`;
  return learnLayout({
    cls: "math-unit",
    place: `Math Meadow · Trick ${u.id}`, title: u.name,
    right: starCount(me.stars),
    main: [
      h("div", { class: "example" }, u.example),
      h("div", { class: "games" },
        stage(1, "See it", "Eva shows you the trick, step by step", `#/math/trick/${id}/see`, check(u.seen)),
        stage(2, "Try it with hints", "8 problems with steps to fill in", `#/math/trick/${id}/try`, check(u.learned)),
        stage(3, "Speedy tricks", "10 problems, no steps. Get 8 right and fast for the badge!", `#/math/trick/${id}/speedy`,
          h("span", { class: "best" }, medal(52, u.badge), u.bestFast ? `Best: ${u.bestFast} of 10` : null))),
    ],
    side: [
      evaBubble(says,
        h("div", { class: "actions" },
          h("a", { class: "btn", href: "#/math/tricks" }, "All tricks"),
          next ? h("a", { class: "btn", href: `#/math/trick/${next.id}` }, "Next trick") : null)),
      eva(says),
    ],
  });
}

// ---------- 1. See it: the lesson ----------

export async function renderLesson(id, { eva: lines, refresh }) {
  let content;
  try { content = await getContent("math"); } catch { return offline(lines, refresh); }
  const unit = content.units.find(u => u.id === id);
  if (!unit) { location.hash = "#/math/tricks"; return h("div"); }
  const steps = unit.lesson;
  const screen = h("div", { class: "screen-holder" });
  let i = 0;

  function draw() {
    stopTalking(); // a new page: Eva stops reading the last one
    const s = steps[i];
    const last = i === steps.length - 1;
    const eqSize = Math.min(92, Math.floor(1300 / s.equation.length));
    // The equation path and the picture play their motion: arrows show where each number comes
    // from, and the dots or blocks move. "Show me again" plays it again.
    const show = h("div", { class: "lesson-show" });
    const picBox = h("div", { class: "lesson-pic" });
    function play() {
      const path = chain(s.show);
      path?.classList.add("pending");
      show.replaceChildren(path ?? h("div", { class: "equation", style: `font-size:${eqSize}px` }, s.equation));
      picBox.replaceChildren(picture(s.picture, {}, { pending: true }));
      onPage(show, async () => {
        await fitPicture(picBox);
        const t = path ? playChain(path, 250) : { firstSay: 0 };
        animatePicture(picBox, t.firstSay ?? 400);
      });
    }
    play();
    screen.replaceChildren(h("div", { class: "screen lesson" },
      h("header", { class: "topbar" },
        h("div", { class: "left" }, homeButton()),
        h("div", { class: "title" }, h("small", {}, `Math Meadow · Trick ${unit.id}`), h("h1", {}, unit.name)),
        h("div", { class: "right step-dots" },
          steps.map((_, n) => h("span", { class: `dot ${n <= i ? "on" : ""}`, "aria-hidden": "true" })),
          h("span", {}, `Step ${i + 1} of ${steps.length}`))),
      h("main", { class: "card main-card" },
        show,
        picBox,
        h("div", { class: "explain" },
          h("div", { class: "text" }, h("h2", {}, s.title), h("p", {}, s.body)),
          h("button", { class: "btn replay", onclick: play }, svg(REPLAY), "Show me again"))),
      h("aside", { class: "side" },
        h("div", { class: "bubble from-right" }, h("p", {}, h("strong", {}, "Eva says: "), s.tip)),
        eva(() => `${s.equation}. ${s.title}. ${s.body} ${s.tip}`, "eva big"),
        h("div", { class: "how card" },
          h("span", { class: "label" }, lines.math.lessonTip),
          h("ol", {}, h("li", {}, "See it"), h("li", {}, "Try with hints"), h("li", {}, "Speedy tricks")))),
      h("footer", { class: "lesson-nav" },
        h("button", { class: "btn", "data-sound": "page", onclick: () => { if (i === 0) location.hash = `#/math/trick/${id}`; else { i--; draw(); } } }, "Back"),
        last
          ? h("button", { class: "btn primary", onclick: async () => {
              await postLessonSeen(id).catch(() => {});
              location.hash = `#/math/trick/${id}/try`;
            } }, "Now you try")
          : h("button", { class: "btn primary", "data-sound": "page", onclick: () => { i++; draw(); } }, "Next"))));
  }
  draw();
  return screen;
}

// ---------- 2 and 3. Try it, Speedy tricks and the warm-up: a round of problems ----------

export async function renderTry(id, ctx) {
  return renderRound(ctx, { mode: "try", unitId: id, load: () => getMathRound(id, "try") });
}
export async function renderSpeedy(id, ctx) {
  return renderRound(ctx, { mode: "speedy", unitId: id, load: () => getMathRound(id, "speedy") });
}
export async function renderWarmup(ctx) {
  return renderRound(ctx, { mode: "warmup", load: getWarmup });
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Clear", "0", "Go"];

async function renderRound(ctx, { mode, unitId, load }) {
  const lines = ctx.eva.math;
  let problems, content, meadow;
  try {
    [problems, content, meadow] = await Promise.all([load(), getContent("math"), getMath()]);
  } catch { return offline(ctx.eva, ctx.refresh); }
  if (!problems?.length) { location.hash = "#/math/tricks"; return h("div"); }

  const unitOf = p => content.units.find(u => u.id === p.unit);
  const unit = unitId ? content.units.find(u => u.id === unitId) : null;
  const firstWarmup = mode === "warmup" && !meadow.learned.length;
  const names = {
    try: { place: `Math Meadow · ${unit?.name}`, title: "Try it with hints", label: `Try ${unitId}` },
    speedy: { place: `Math Meadow · ${unit?.name}`, title: "Speedy tricks", label: `Speedy ${unitId}` },
    warmup: { place: "Math Meadow · Daily warm-up", title: "Speedy tricks", label: "Warm-up" },
  }[mode];
  const state = { session: newSession(), idx: 0, right: 0, fastRight: 0, earned: 0, stars: ctx.me.stars, badge: false };
  const holder = h("div", { class: "screen-holder" });
  // Eva stays the same button from one redraw to the next, so she keeps talking while the screen changes.
  let evaSays = "";
  const evaBtn = eva(() => evaSays);

  function play() {
    const p = problems[state.idx];
    const u = unitOf(p);
    // The boxes, in order. In "try it" (and after "Show trick") she fills every one;
    // otherwise only the last one, which is always the answer.
    // `tried` is her last number for a box that was not quite right: it stays on screen (in the box
    // and the picture) so she can see what happened, until she types again.
    const boxes = p.steps.flatMap((s, line) => s.line.filter(t => t.box != null).map(t => ({ value: t.box, name: t.name, line, state: "", tried: null })));
    const final = boxes[boxes.length - 1];
    const answer = final.value;
    let steps = mode === "try";
    let hint = steps, input = "", tries = 0, boxMisses = 0, busy = false, done = false;
    let feedback = "", evaText = mode === "try" ? lines.tryStart : (firstWarmup && state.idx === 0 ? lines.warmupFirst : lines.speedyStart);
    const shownAt = performance.now();
    const active = () => steps ? boxes.find(b => !b.state || b.state === "missed") : final;
    // After she finishes a step, it stays on screen for a moment with her numbers in it (the "held"
    // line), then the next step lights up. Tapping a key moves on straight away.
    let held = -1, heldTimer = null;
    // Motion: which step's numbers have flown in, and the last picture (it moves when it changes).
    let flown = 0, lastPic = "";
    const colors = NUMBER_COLORS[p.trick] || {};
    const boxLine = name => boxes.find(b => b.name === name)?.line ?? -1;
    const HOLD_MS = 1600;
    function hold(line) {
      held = line;
      clearTimeout(heldTimer);
      heldTimer = setTimeout(() => { if (held === line && holder.isConnected && problems[state.idx] === p) { release(); draw(); } }, HOLD_MS);
    }
    function release() { held = -1; clearTimeout(heldTimer); feedback = ""; }
    // What she has typed into a line's boxes, for its picture.
    const givenOn = line => Object.fromEntries(boxes.filter(b => b.line === line).flatMap(b =>
      b.state === "right" || b.state === "shown" ? [[b.name, { value: b.value, ok: true }]]
        : b.state === "missed" && b.tried != null ? [[b.name, { value: b.tried, ok: false }]] : []));

    function draw() {
      const now = held >= 0 ? null : active();
      const boxEl = b => h("span", { class: `box ${b.state} ${!done && b === now ? "active" : ""} ${b.state === "missed" && !input ? "tried" : ""}`, "data-box": b.name },
        b.state === "right" || b.state === "shown" ? b.value
          : !done && b === now ? (input || (b.state === "missed" && b.tried != null ? b.tried : "?")) : "");
      let task, pic = null;
      if (steps) {
        // One row per step: a number, then the line. The step she is on is a yellow card with an
        // arrow, steps she has done get a tick, and the picture under them shows the step's idea.
        let k = 0;
        const nowLine = held >= 0 ? held : done ? -1 : now?.line ?? -1;
        const stepState = n => n === held ? "now just-done" : n === nowLine ? "now"
          : boxes.filter(b => b.line === n).every(b => b.state === "right" || b.state === "shown") ? "done" : "todo";
        // A number in a step: purple or pink like its picture, or (when she found it in an earlier
        // box) green, and empty until that box is done, so a step never gives an earlier box away.
        const found = name => boxes.some(b => b.name === name && (b.state === "right" || b.state === "shown"));
        const numEl = (t, line) => {
          const from = boxLine(t.v);
          if (from >= 0 && from < line) {
            return found(t.v) ? h("span", { class: "num found", "data-from": t.v }, t.t) : h("span", { class: "box later", "aria-label": "a number from an earlier step" });
          }
          return h("span", { class: `num ${colors[t.v] ? `nc ${colors[t.v]}` : ""}`, "data-from": line > 0 && (t.v === "a" || t.v === "b") ? `sum-${t.v}` : null }, t.t);
        };
        const [sa, sop, sb] = p.text.split(" ");
        const sumNum = (t, v) => h("span", { class: `num ${colors[v] ? `nc ${colors[v]}` : ""}`, "data-box": `sum-${v}` }, t);
        task = h("div", { class: "steps" },
          h("div", { class: "sum" }, sumNum(sa, "a"), ` ${sop} `, sumNum(sb, "b"), " = ?"),
          p.steps.map((s, n) => {
            const st = stepState(n);
            return h("div", { class: `step-line ${st}`, "aria-current": n === nowLine ? "step" : null },
              h("span", { class: "step-num", "aria-label": /done/.test(st) ? `Step ${n + 1}, done` : `Step ${n + 1}` },
                /done/.test(st) ? svg(TICK) : n + 1),
              h("span", { class: "step-text" }, s.line.map(t => t.box != null ? boxEl(boxes[k++]) : t.v ? numEl(t, n) : h("span", {}, t.t))));
          }));
        // The picture of the step she is on, with the numbers she has typed in it.
        const picLine = nowLine >= 0 ? nowLine : p.steps.length - 1;
        const given = givenOn(picLine);
        const spec = stepPicture(p.trick, p.vars, picLine, given);
        const key = spec ? `${state.idx}:${picLine}:${JSON.stringify(spec)}:${JSON.stringify(given)}` : "";
        const moves = key !== lastPic;
        lastPic = key;
        pic = spec ? h("div", { class: "step-pic" }, picture(spec, given, { pending: moves })) : null;
      } else {
        const chars = p.text.length + 2;
        const size = Math.min(120, Math.floor(620 / (0.55 * chars + 0.6 * Math.max(2, String(answer).length) + 0.6)));
        task = h("div", { class: "hero", style: `font-size:${size}px` }, h("span", {}, `${p.text} =`), boxEl(final));
      }
      const lineHint = steps && now && !done ? `Step ${now.line + 1}: ${p.steps[now.line].hint}` : null;
      const heldText = held >= 0 && held < p.steps.length - 1 ? `Step ${held + 1} done! Next comes step ${held + 2}.` : null;
      const trickBtn = mode !== "try" && !done
        ? h("button", { class: "btn", onclick: toggleTrick }, steps ? "Hide trick" : "Show trick")
        : null;
      const pad = KEYS.map(k => {
        const label = k === "Go" && done ? "Next" : k;
        return h("button", { class: `key ${k === "Go" ? "go" : k === "Clear" ? "clear" : ""}`, onclick: () => press(k),
          "data-sound": /\d/.test(k) ? "none" : null,
          disabled: done && k !== "Go" ? true : null }, label);
      });

      holder.replaceChildren(h("div", { class: `screen learn math-round ${mode} ${steps ? "show-steps" : ""}` },
        h("header", { class: "topbar" },
          h("div", { class: "left" }, homeButton()),
          h("div", { class: "title" }, h("small", {}, names.place), h("h1", {}, names.title)),
          h("div", { class: "right" },
            h("div", { class: "stars" }, h("img", { src: "/img/star.svg", alt: "" }), h("b", {}, state.earned), h("span", {}, "this round")))),
        h("main", { class: "card main-card" },
          h("div", { class: "progress" },
            problems.map((_, n) => h("span", { class: `seg ${n < state.idx ? "done" : n === state.idx ? "now" : ""}`, "aria-hidden": "true" })),
            h("span", {}, `${mode === "try" ? "Problem" : "Question"} ${state.idx + 1} of ${problems.length}`)),
          task,
          pic,
          h("p", { class: "feedback", "aria-live": "polite" }, feedback),
          h("div", { class: "eva-row" }, evaBtn,
            h("div", { class: "bubble" }, h("p", {}, h("strong", {}, "Eva: "), heldText || lineHint || evaText), trickBtn))),
        h("aside", { class: "card pad", "aria-label": "Number pad" }, pad)));
      evaSays = `${feedback} ${heldText || lineHint || evaText}`.trim();
      const screenEl = holder.firstElementChild;
      onPage(screenEl, async () => {
        if (pic) await fitPicture(pic);
        if (pic?.querySelector(".picture.pending")) animatePicture(pic, 150);
        // A new step lights up: the numbers it gets from earlier steps fly down into it.
        const line = steps && !done && held < 0 ? now?.line ?? -1 : -1;
        if (line > 0 && line !== flown) {
          flown = line;
          const row = screenEl.querySelector(".step-line.now");
          const pairs = [...(row?.querySelectorAll("[data-from]") || [])].map(to => ({ to, from: screenEl.querySelector(`[data-box="${to.dataset.from}"]`) })).filter(x => x.from);
          flyNumbers(screenEl, pairs);
        }
      });
    }

    function toggleTrick() {
      release();
      steps = !steps;
      hint = true;
      input = "";
      if (steps) evaText = lines.showTrick;
      draw();
    }

    function press(k) {
      if (busy) return;
      if (held >= 0) release(); // she is ready: on to the next step
      if (k === "Go") return done ? next() : go();
      if (done) return;
      if (k === "Clear") input = "";
      else if (input.length < 4) { input = input === "0" ? k : input + k; sound("key", k); }
      feedback = "";
      draw();
    }

    async function go() {
      const box = active();
      if (!input || !box) return;
      const value = Number(input);
      input = "";
      if (box !== final) {
        // A step box: checked here; only the answer goes to the server.
        // Her number goes into the box and the picture: green when right; when not quite, it stays
        // there in pink and the picture shows what it means, so she can see what to change.
        if (value === box.value) { box.state = "right"; boxMisses = 0; feedback = lines.boxYes; sound("step"); }
        else if (++boxMisses < 2) { box.state = "missed"; box.tried = value; feedback = lines.notQuiteLook; sound("miss"); }
        else { box.state = "shown"; boxMisses = 0; feedback = say(lines.boxShown, { value: box.value }); sound("reveal"); }
        // The step is finished: keep it on screen for a moment before the next one lights up.
        if (box.state !== "missed" && boxes.filter(b => b.line === box.line).every(b => b.state === "right" || b.state === "shown")) {
          if (box.state === "right") feedback = lines.stepYes;
          hold(box.line);
        }
        return draw();
      }
      busy = true;
      tries++;
      let res;
      try {
        res = await postAnswer({ game: "math", session: state.session, label: names.label, unit: p.unit, mode,
          n: p.n, chosen: String(value), ms: Math.round(performance.now() - shownAt), hint });
      } catch {
        // Can't reach the server: check it here so she can keep going. No stars are saved.
        res = { ok: value === answer, stars: 0, balance: state.stars, fast: false, badge: false };
      }
      busy = false;
      state.stars = res.balance;
      if (res.ok) {
        done = true;
        final.state = "right";
        boxes.forEach(b => { if (!b.state || b.state === "missed") b.state = "right"; });
        state.right++;
        state.earned += res.stars;
        if (res.stars === 2) state.fastRight++;
        if (res.badge) state.badge = true;
        cheer({ stars: res.stars, badge: res.badge });
        const stars = res.stars === 2 ? lines.fastStars : res.stars ? lines.oneStar : "";
        feedback = `${pickOne(lines.yes)} ${p.text} = ${answer}. ${stars}`.trim();
        if (steps) evaText = lines.stepsDone;
        if (res.badge) evaText = say(lines.badge, { name: u.name });
        draw();
        // Speedy rounds move on by themselves; in "try it" she looks at her steps first.
        if (!steps && !res.badge) setTimeout(() => { if (holder.isConnected && problems[state.idx] === p) next(); }, 1200);
        return;
      }
      if (tries < 2) {
        final.state = "missed";
        final.tried = value;
        sound("miss");
        feedback = steps ? lines.notQuiteLook : lines.notQuite;
        return draw();
      }
      // Second miss: show the answer and move on. It comes back in a later round.
      done = true;
      boxes.forEach(b => { if (b.state !== "right") b.state = "shown"; });
      sound("reveal");
      feedback = say(lines.reveal, { answer });
      if (steps) evaText = lines.stepsDone;
      draw();
    }

    function next() {
      if (problems[state.idx] !== p) return;
      state.idx++;
      state.idx < problems.length ? play() : results();
    }

    draw();
  }

  function results() {
    sound("done");
    const n = problems.length;
    const buttons = [];
    let head, line;
    if (mode === "try") {
      head = [h("span", { class: "big" }, `${state.right} of ${n}`), h("span", {}, "done with the steps")];
      line = lines.tryDone;
      buttons.push(h("a", { class: "btn primary", href: `#/math/trick/${unitId}/speedy` }, "Speedy tricks"),
        h("button", { class: "btn", onclick: () => ctx.refresh() }, "Try again"));
    } else if (mode === "speedy") {
      head = [h("span", { class: "big" }, `${state.fastRight} of ${n}`), h("span", {}, "right and fast")];
      const d = lines.speedyDone;
      line = state.badge ? d.badge : state.fastRight >= 6 ? d.most : state.right >= n / 2 ? d.some : d.few;
      const nextUnit = content.units.find(x => x.id === unitId + 1);
      buttons.push(h("button", { class: `btn ${state.badge && nextUnit ? "" : "primary"}`, onclick: () => ctx.refresh() }, "Play again"));
      if (state.badge && nextUnit) buttons.push(h("a", { class: "btn primary", href: `#/math/trick/${nextUnit.id}` }, "Next trick"));
      if (!state.badge && state.right < n / 2) buttons.push(h("a", { class: "btn", href: `#/math/trick/${unitId}/try` }, "Try with steps"));
    } else {
      head = [h("span", { class: "big" }, "Warm-up done!")];
      line = say(lines.warmupSummary, { n, stars: state.earned });
      buttons.push(h("button", { class: "btn", onclick: () => ctx.refresh() }, "Play again"),
        h("a", { class: "btn primary", href: "#/stable" }, "Visit your unicorn"));
    }
    const back = mode === "warmup" ? h("a", { class: "btn", href: "#/math" }, "Math Meadow")
      : h("a", { class: "btn", href: `#/math/trick/${unitId}` }, "Back to trick");

    holder.replaceChildren(learnLayout({
      cls: "math-results",
      place: names.place, title: mode === "warmup" ? "Speedy tricks" : "Round done!",
      right: starCount(state.stars),
      main: [
        h("img", { class: "big-star", src: "/img/star.svg", alt: "" }),
        h("div", { class: "score" }, head),
        h("div", { class: "rewards" },
          h("span", { class: "reward" }, h("img", { src: "/img/star.svg", alt: "" }), `+${state.earned} stars`),
          state.badge ? h("span", { class: "reward" }, medal(44), `${unit.name} badge`) : null),
      ],
      side: [evaBubble(line, h("div", { class: "actions" }, buttons, back)), eva(line)],
    }));
  }

  play();
  return holder;
}
