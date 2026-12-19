# Sarina App

A learning app made for Sarina, a 3rd grader: math, kanji and English, with drills, games, tricks and tips, and stars to earn. It should be visual, fun and cute, and it will keep growing over time. It is a unicorn world: Home and four places (Math Meadow, Kanji Garden, Story Cottage, Unicorn Stable). The games are being built from the PRD (https://claude.ai/artifact/XH8DFpXFcNyqSHGvkiYAai), one Linear ticket at a time. Today the kanji quiz (Kanji Garden), the number tricks with the daily warm-up (Math Meadow), and Story time, Word match and the Spelling bee (Story Cottage) work.

- Notion (goals, history, idea backlog): https://app.notion.com/p/Sarina-App-43694d066c1a81b7892dd22f54273daf
- Linear project "Sarina App" (P-ASC-9, team Ascii27): https://linear.app/ascii27/project/sarina-app-ab8eaf58eb38
- GitHub: https://github.com/ascii27/sarina-app (private)
- Live: https://sarina-app.exe.xyz

## Layout

- `server.js`: a Node `http` server with **no dependencies**. Keep it that way unless there's a strong reason; there is no `npm install` or build step.
- `lib/progress.js`: game rules over the history file: stars per answer, the star balance, her profile. Rules live on the server (or in `data/`), never only in screen code, so a later React Native client can reuse them.
- `lib/kanji.js`: Kanji Garden rules: flowers (right on the first try 3 times in a row), missed kanji (latest first try was a miss) and the order of a round (recent misses come sooner).
- `lib/story.js`: Story Cottage rules: which stories are open (the first, then one more for each finished story), checking story questions (the reply quotes the sentence or names the paragraph to re-read), the finish bonus, the words she has read and a Word match round (missed words first), and checking word answers.
- `lib/spelling.js`: Spelling bee rules: the word lists (grade 2 and 3 lists from `data/spelling.json`, plus one list per finished story from its story words), which lists are open (grade 3 after 5 grade 2 lists are learned), learned lists (a perfect test), words that come back (missed in a test, until spelled right on a first try), the letter tiles, checking a spelling (letters in the right place) and the perfect-test bonus.
- `lib/math.js`: Math Meadow rules: how each trick makes problems and the numbers in its steps, checking an answer from the problem key, "fast", badges (8 of 10 right and fast in one speedy round), learned tricks (8 right in "try it"), the daily warm-up and which problems come back (latest first try was missed, slow or hinted).
- `public/index.html`: the app shell. It loads plain ES modules from `public/js/` (no framework, no build) and `public/css/app.css`, which imports `public/css/tokens.css`.
  - `js/app.js`: hash routing (`#/home`, `#/math`, `#/kanji`, `#/story`, `#/stable`, `#/kanji/quiz`, `#/kanji/quiz/<1-5|missed|all>`, `#/math/tricks`, `#/math/trick/<id>[/see|/try|/speedy]`, `#/math/warmup`, `#/story/time`, `#/story/time/<id>`, `#/story/words`, `#/story/spell`, `#/story/spell/<list>`, `#/story/spell/<list|missed>/<practice|test>`) and scaling the 1180 x 820 frame to the screen.
  - `js/ui.js`: shared pieces, including `learnLayout` (top bar, main card, side column with Eva).
  - `js/places.js`: the four places and their games. `js/home.js` and `js/place.js` draw the screens.
  - `js/kanji.js`: the kanji quiz: level menu with the garden, a round, and the results.
  - `js/math.js`: Math Meadow: the trick list, a trick's page, the lesson ("See it"), and rounds with the number pad ("Try it", "Speedy tricks", the warm-up). `js/math-pictures.js` draws the lesson pictures (ten-frames, base-ten blocks, groups, number cards), `js/math-motion.js` animates them and draws the lesson's equation path (arrows that show where each number comes from), and `js/math-step-pictures.js` makes the step pictures in "try it" from the problem's numbers and what she typed. `js/talk.js` makes Eva read her words out loud (the iPad's voice) when she is tapped.
  - `js/story.js`: Story Cottage: the story shelf, a story with its questions and story words, and Word match (match words to meanings, then fill the gap). `js/story-pictures.js` draws the picture on top of each story.
  - `js/spelling.js`: the Spelling bee: the lists (tabs for grade 2, grade 3 and story words), one list's page, and a round (practice with letter tiles and a first-letter hint, or a test with an A to Z keyboard), and the results.
  - `js/voice.js` and `js/voice-worker.js`: Eva's speaking voice. The worker runs kokoro-js 1.2.1 (Apache-2.0, loaded from jsDelivr) with the `onnx-community/Kokoro-82M-v1.0-ONNX` model (q8, about 92 MB, from Hugging Face, kept by the browser) in WebAssembly, so the screen never freezes. Clips are made in the background, newest screen first: the Spelling bee lists screen starts the voice and makes the clips for her next unlearned list, a list page and a round make theirs, and a tapped word jumps the queue. A word whose clip isn't made yet looks "getting ready" (a faded speaker, a pulse and an Eva line when tapped). Clips are kept in the Cache API (`eva-voice-v1`), so each one is made once per device. The server sends COOP and COEP on every response (cross-origin isolation), so the ONNX runtime can use up to 4 threads instead of 1. **Anything loaded from another site must allow that** (CORS, or `Cross-Origin-Resource-Policy: cross-origin`): Google Fonts, jsDelivr and Hugging Face do. The worker hides `navigator.gpu` before loading kokoro-js and uses one WASM thread: with WebGPU visible (Safari 26 turns it on), transformers.js takes WebGPU code paths even on WASM, and in Safari that stalled. If the model can't load (an error, 40 seconds with no progress, or 3 minutes in all), a clip fails or takes over 25 seconds, or she taps "Use the iPad voice", the iPad's `speechSynthesis` speaks instead. Each device reports how it went (engine, load time, the first clip's time and then the average of the next three, whether it is isolated and its cores, or the error and how far loading got) to `POST /api/voice/stats`, which only logs it: see it with `journalctl -u kanji-quiz | grep voice`. kokoro-js won't run in a future React Native app.
  - `js/sound.js`: the sound effects (Web Audio tones, no sound files) and the on/off switch on Home. Every button and link gets the tap sound from one listener; a button can pick another sound with `data-sound="<name>"` or none with `data-sound="none"`. See Sounds in `design/README.md`.
- `/kanji.html` (the old quiz page) redirects to `#/kanji/quiz`.
- `public/img/`: copies of `design/characters/*.svg`, plus the app icon (`icon.svg`, rendered to PNGs with `rsvg-convert`). `public/css/tokens.css` is a copy of `design/tokens.css`: change both together.
- `public/manifest.webmanifest`: lets her add the app to the iPad's Home Screen.
- `data/questions.json`: the kanji questions. `data/math.json`: the number tricks (see Math tricks below). `data/stories.json`: the stories (see Stories below). `data/spelling.json`: the spelling word lists (see Spelling bee below). `data/eva.json`: Eva's lines (the kanji quiz lines are under `kanji`, Math Meadow's under `math`). The server re-reads data files on every request, so edits show up without a restart.
- `deploy.sh` and `kanji-quiz.service`: deploy to the exe.dev VM, which runs a systemd service.
- `design/`: the design styles for the app (style guide, tokens, characters, screen designs). Reference material, not served by the app. See Design below.

## Commands

```sh
npm start        # http://localhost:8000 (PORT and HOST env vars override)
npm run deploy   # scp to sarina-app.exe.xyz, restart kanji-quiz, then check /healthz (see Deploying)
```

```sh
npm test         # node --test: the rules in lib/ and the API (starts the server on a spare port)
```

There is no linter. Tests use only Node's built-in `node:test`. To check a screen, run the server and use the page.

## Deploying

The live app at https://sarina-app.exe.xyz runs on an exe.dev VM as the systemd service `kanji-quiz` (user `exedev`, app in `~/kanji-quiz`). `deploy.sh` copies the files from **your working tree**, so what's on disk is what goes live.

When: deploy after a PR is merged into `main`, so the live app always matches `main`. Don't deploy an unmerged branch unless Michael asks for it.

Steps:

1. Get a clean, up-to-date `main`: `git fetch origin && git checkout main && git pull --ff-only` and check that `git status` is clean. If you are on another branch with work in progress, use a worktree instead: `git worktree add /tmp/sarina-deploy origin/main` and run the deploy from there.
2. Check that SSH works: `ssh sarina-app.exe.xyz true`. exe.dev lets in the SSH keys registered to Michael's exe.dev account; no other secret is needed. If this fails, stop and tell Michael (the machine's key may need adding with `ssh exe.dev ssh-key add`). Don't try other hosts or credentials.
3. Run `npm run deploy`. It copies `server.js`, `package.json`, `lib/`, `public/` and `data/` to the VM, installs `kanji-quiz.service`, restarts the service, then curls `/healthz`. It must end with `ok — deployed to https://sarina-app.exe.xyz/`.
4. Check the live app: `curl -fsS https://sarina-app.exe.xyz/api/me` and `/api/kanji` should return JSON, and the screens the change touched should load (open them in a browser if you can).
5. Say what was deployed (the commit hash from `git rev-parse --short HEAD`) in the Linear ticket or PR.

Rules:

- Never touch `/home/exedev/kanji-quiz-data/history.jsonl` on the VM: it is Sarina's progress record. Deploys don't copy over it, and you must not delete, edit or replace it by hand.
- The deploy doesn't remove files that a change deleted. If a deleted file would still be served and matter, remove it on the VM by hand (only inside `~/kanji-quiz`).
- To roll back, check out the last good commit of `main` (in a worktree) and run `npm run deploy` from there.
- If the deploy or the health check fails, look at `ssh sarina-app.exe.xyz 'journalctl -u kanji-quiz -n 50 --no-pager'`, fix the problem or roll back, and tell Michael.

## API

- `GET /api/questions[?level=N]`: the question list.
- `POST /api/answers` `{ game?, session, label, n, chosen, ms?, hint?, unit?, mode? }`: the **server** decides whether the answer is right and how many stars it earns (2 for right on the first try with no hint, 1 for any other right answer; math also needs it to be fast). The try number is counted per session, so each round uses a new session. `game` is `kanji` (the default), `math`, `story`, `words` or `spelling`. Math answers send `unit`, `mode` (`try`, `speedy` or `warmup`) and `n`, the problem key such as `"47+9"` or `"9x23"`: the server works the answer out from the key, and "try" answers always count as a hint. Story answers send `game: "story"`, `n` (`"<story>-<question>"`) and `chosen` (the choice index); they earn 2 stars on the first try, 1 on the second and none after. The reply adds `quote` and `para` when right, `para` (the paragraph to re-read) after a first miss, and `answer` with `quote` after a second miss; the answer that finishes a story also returns `finished: { bonus, opened }` (3 bonus stars, and the story it opened). Word match answers send `game: "words"`, `mode` (`match`: `chosen` is the meaning; `gap`: `chosen` is the word) and `n`, the word; a gap reply has `answer` once it is right or missed twice. Spelling answers send `game: "spelling"`, `list` (a list id such as `"4"` or `"s2"`), `mode` (`practice` or `test`), `n` (the word), `chosen` (her letters) and `hint` (she used the first-letter hint); the reply has `right` (per letter of the word: is her letter in that place right), `show` with `showMs` after a second practice miss (show the word, then one more try), and `answer` after the last try (the third in practice, the only one in a test). The test answer that makes a perfect test also returns `perfect: { bonus, learnedNow, opened }` (5 bonus stars; `opened` is `"grade3"` when it opened the grade 3 lists). Returns `{ ok, stars, balance, try, bloomed, fast, badge }`, where `bloomed` is true when this answer grew a new flower and `badge` when it earned a trick's badge.
- `GET /api/math[?tz=<minutes>]`: Math Meadow: each trick with `seen`, `learned`, `bestFast` and `badge`, the learned tricks, and `warmupDoneToday` (in her time zone: `tz` is `Date.getTimezoneOffset()`).
- `GET /api/math/round/<unit>/<try|speedy>`: the problems for a round (8 or 10), each `{ unit, n, text, trick, vars, steps }`, where `steps` are lines of text and boxes (the last box is the answer) and `vars` the numbers in them (for the step pictures). Speedy rounds bring back up to 4 problems she was slow on or missed.
- `GET /api/math/warmup`: today's warm-up: 6 problems mixed from learned tricks (the first trick if none yet).
- `POST /api/math/seen` `{ unit }`: she watched a trick's lesson to the end.
- `GET /api/story`: Story Cottage: each story with `unlocked` and `finished`, and how many story words she has read.
- `GET /api/story/<id>`: one open story without its answers (403 while locked): `paragraphs`, `words` with meanings, and `questions`, each `{ n, q, choices }` with `n` like `"1-2"`.
- `GET /api/words/round`: a Word match round from the words of finished stories (404 before the first): `match: { words, meanings }` (up to 6) and `gap: [{ n, sentence, choices }]` (up to 4).
- `GET /api/spelling`: the Spelling bee: each list `{ id, grade (2, 3 or "story"), title, pattern, count, unlocked, learned, missed, sample }`, `learnedGrade2`, `unlockGrade3`, `missed` (words to practise) and `voice`.
- `GET /api/spelling/list/<id>`: one open list (403 while locked): its words, each with `say` (what Eva says) and `missed`.
- `GET /api/spelling/round/<id|missed>/<practice|test>`: a round: `items`, each `{ n, list, gap, say, letters, tiles? }` (`tiles` in practice only), in the server's order (missed words first in practice). `missed` is practice only (404 when there are none).
- `POST /api/voice/stats` `{ engine, loadMs?, genMs?, error? }`: how Eva's voice did on a device. Logged, never stored.
- `GET /api/me`: her star balance (worked out from history, never stored), owned treats, outfit and unicorn name.
- `GET /api/content/:name`: a content file from `data/` (only names listed in `CONTENT` in `server.js`).
- `GET /api/kanji`: the Kanji Garden: each level with its flowers, the missed kanji, and the number of flowers.
- `GET /api/kanji/round/<level|missed|all>`: the questions for one round, in the order the server picked.
- `GET /api/stats`: kanji tallies per question and the 30 most recent kanji sessions (no screen uses it now; handy for checking her progress).
- `GET /healthz`: returns `ok`.

## Question format

```json
{"n":1,"lv":1,"q":"[けん]{大会|たいかい}","answer":"県","wrong":["具","見","員"],"hint":"Look for the one with 小 at the bottom."}
```

- `n` is a unique id. Answer history refers to it, so never renumber or reuse an `n`.
- `lv` is the level.
- In `q`, `[reading]` marks the blank the kanji fills, and `{漢字|よみ}` is a word shown with its furigana.
- `wrong` holds the distractors: kanji that look or sound similar.
- `hint` is what Eva says after "It is read けん.": a part of the kanji to look for that the distractors don't have. It must never show the answer. Level 5 hints also say how much of the reading the kanji covers.

## Math tricks

`data/math.json` has `rounds` (round sizes, the badge rule and when a trick counts as learned) and one entry per trick in `units`:

- `id`: the unit number, also stored in history rows. Never renumber.
- `trick`: which generator in `lib/math.js` makes its problems. `rule` says in words what problems it makes.
- `name`, `example`, `tip`: what the menus show. `fastMs`: an answer this quick (with no hint, first try) earns 2 stars and counts toward the badge.
- `lesson`: 3 to 5 steps, each `{ equation, title, body, tip, show, picture }`. Pictures are drawn by `public/js/math-pictures.js` (its header explains the letters: P purple, K pink, G dashed; lowercase letters move: `p`/`k` arrive, `g` is a spot whose thing just left). `show` is the equation path on top: `from` (the line it came from), `to` (the new line) and `moves` (arrows between them, with a `say` label), explained at the top of `public/js/math-motion.js`. `npm test` checks that `to` (or `from` then `to`) reads as `equation`, and that a split's parts add up.
- `steps`: the lines for "try it" and "Show trick". Numbers keep their names, so the screen colors them (`NUMBER_COLORS` in `math-step-pictures.js`) and flies a number she found in an earlier box down into the step that uses it. Each line also gets a picture of its idea, made on the screen by `public/js/math-step-pictures.js` from the problem's `vars` (sent with each problem) and the numbers she typed. A new trick needs its pictures there too; `npm test` checks each picture has a spot for every box and never shows a box's number before she answers. `{a}` shows a number from the trick's `vars()` in `lib/math.js`, `[name]` is a box she fills in. The last box must be `[answer]`. Each line has a `hint` for Eva.

To add a trick: add its generator and `vars()` to `TRICKS` in `lib/math.js`, then its entry in `data/math.json`. `npm test` checks every trick's steps add up to the answer.

## Stories

`data/stories.json` has `rounds` (Word match sizes, the finish bonus, and `starTries`: tries that can earn stars) and `stories`, in reading order:

- `id`: the story number, also stored in history rows. Never renumber.
- `title`, `paragraphs` (120 to 200 words in all, for a 3rd grader), and `picture` (see `public/js/story-pictures.js`).
- `questions`: 3 each, `{ q, choices (3), answer (index), para, quote }`. `quote` is the sentence that shows the answer, copied exactly from paragraph `para`.
- `words`: up to 5, `{ word, meaning, gap, wrong }`. `word` is spelled as it appears in the story and must be unique across stories (Word match answers are keyed by it). `gap` is a "fill the gap" sentence with `___`, and `wrong` the 2 other choices.

`npm test` checks the word counts, that quotes and words are in the text, and that words are unique.

## Spelling bee

`data/spelling.json` has `voice` (the Kokoro voice, `af_heart`), `rounds` (extra tiles, tries, how long a word is shown, grade 3 unlock, the perfect-test bonus, the missed-words round size) and `lists`:

- `id`: the list number, also stored in history rows (as a string). Never renumber. Story lists are made from `data/stories.json` with ids `s<story id>`.
- `grade` (2 or 3), `title` (the spelling pattern) and `pattern` (an example), and 10 `words`, each `{ word, sentence }`. Words are lowercase letters only and unique across lists; the sentence (10 words at most) contains the word.

`npm test` checks all of that. Michael reviews the lists.

## Data

Answer history is an append-only JSONL file. Answer rows carry `game`, `try`, `ms`, `hint` and `stars` (math rows also `unit`, `mode` and `fast`, with `n` as the problem key); story rows also carry `story`, words rows `mode`, spelling rows `list` and `mode`; a `lesson` row marks a trick's lesson as watched; a `bonus` row with `reason: "story"` is a finished story (3 stars, and it opens the next story); a `bonus` row with `reason: "spelling"` is a perfect spelling test (5 stars, and the list is learned); rows from before the unicorn world have none of these and count as kanji answers worth 2 stars when right. Purchases and unicorn changes will be rows in the same file (see `lib/progress.js`). Its path is `HISTORY_FILE`: `/home/exedev/kanji-quiz-data/history.jsonl` on the VM, `var/history.jsonl` locally (gitignored). It lives outside the app folder so deploys never overwrite it. Don't delete or rewrite it: it is Sarina's progress record.

## Design

The app's look is defined in `design/`. **Read `design/README.md` before building or changing any screen**, and follow it.

- `design/README.md`: the style guide (the unicorn world idea, colors, type, shapes, layout, characters, how Eva talks, learning patterns).
- `design/tokens.css`: colors, fonts, sizes and shapes as CSS variables. Use these values; don't invent new ones.
- `design/characters/`: SVGs of the unicorn, Eva the helper robot, the bunny, the fairy, the elf and the star. Reuse them rather than redrawing.
- `design/previews/*.png`: a picture of each designed screen (home, making tens, speedy facts, story time, word match, fill the gap, kanji, star shop).
- `design/screens/*.dc.html`: the source of each designed screen, exported from the design canvas. Reference only: they need the canvas runtime and are not app code. Read them for exact markup, sizes and copy.
- Design canvas (editable): https://claude.ai/artifact/RMQSoV7hWrWvbhxpUve2BE

The short version:

- iPad in landscape (1180 x 820), touch only.
- Home is a unicorn world: Sarina's unicorn under a rainbow, with four places to visit: Math Meadow, Kanji Garden, Story Cottage and the Unicorn Stable. Each place has its own background color.
- One ink color (`#35255A`) for all text and outlines; warm white cards with a 3px outline and big round corners; one deep purple primary button per screen; no gradients, shadows or emoji.
- Fonts: Baloo 2 for headings, numbers and buttons; Nunito for other text; Zen Maru Gothic for Japanese.
- Eva the robot is the helper on every learning screen. Her hints teach the strategy, not the answer, and she never says "wrong".
- Stars are the reward and are spent on the unicorn in the Stable.


## Working conventions

- Plan work in Linear (the Sarina App project). Ideas that aren't ready to become tickets go in the Notion page's idea backlog. Michael decides when an idea becomes a ticket.
- The audience is a child: the UI should be visual, encouraging and cute, and text should suit a 3rd grader. Buttons and instructions are in English; kanji practice content is Japanese, with furigana for kanji.
- New screens follow `design/README.md`. When a design decision changes, update `design/` in the same change.
