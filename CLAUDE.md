# Sarina App

A learning app made for Sarina, a 3rd grader: math, kanji and English, with drills, games, tricks and tips, and stars to earn. It should be visual, fun and cute, and it will keep growing over time. It is a unicorn world: Home and four places (Math Meadow, Kanji Garden, Story Cottage, Unicorn Stable). The games are being built from the PRD (https://claude.ai/artifact/XH8DFpXFcNyqSHGvkiYAai), one Linear ticket at a time. Today only the kanji quiz works.

- Notion (goals, history, idea backlog): https://app.notion.com/p/Sarina-App-43694d066c1a81b7892dd22f54273daf
- Linear project "Sarina App" (P-ASC-9, team Ascii27): https://linear.app/ascii27/project/sarina-app-ab8eaf58eb38
- GitHub: https://github.com/ascii27/sarina-app (private)
- Live: https://sarina-app.exe.xyz

## Layout

- `server.js`: a Node `http` server with **no dependencies**. Keep it that way unless there's a strong reason; there is no `npm install` or build step.
- `lib/progress.js`: game rules over the history file: stars per answer, the star balance, her profile. Rules live on the server (or in `data/`), never only in screen code, so a later React Native client can reuse them.
- `public/index.html`: the app shell. It loads plain ES modules from `public/js/` (no framework, no build) and `public/css/app.css`, which imports `public/css/tokens.css`.
  - `js/app.js`: hash routing (`#/home`, `#/math`, `#/kanji`, `#/story`, `#/stable`) and scaling the 1180 x 820 frame to the screen.
  - `js/ui.js`: shared pieces, including `learnLayout` (top bar, main card, side column with Eva).
  - `js/places.js`: the four places and their games. `js/home.js` and `js/place.js` draw the screens.
- `public/kanji.html`: the old kanji quiz, unchanged except for a button back to Kanji Garden. ASC-174 restyles it into the app.
- `public/img/`: copies of `design/characters/*.svg`, plus the app icon (`icon.svg`, rendered to PNGs with `rsvg-convert`). `public/css/tokens.css` is a copy of `design/tokens.css`: change both together.
- `public/manifest.webmanifest`: lets her add the app to the iPad's Home Screen.
- `data/questions.json`: the kanji questions. `data/eva.json`: Eva's lines. The server re-reads data files on every request, so edits show up without a restart.
- `deploy.sh` and `kanji-quiz.service`: deploy to the exe.dev VM, which runs a systemd service.
- `design/`: the design styles for the app (style guide, tokens, characters, screen designs). Reference material, not served by the app. See Design below.

## Commands

```sh
npm start        # http://localhost:8000 (PORT and HOST env vars override)
npm run deploy   # scp to sarina-app.exe.xyz, restart kanji-quiz, then check /healthz
```

There are no tests or linter yet. To check a change, run the server and use the page (and `curl` the API).

## API

- `GET /api/questions[?level=N]`: the question list.
- `POST /api/answers` `{ game?, session, label, n, chosen, ms?, hint? }`: the **server** decides whether the answer is right and how many stars it earns (2 for right on the first try with no hint, 1 for any other right answer). `game` defaults to `kanji`; only `kanji` is accepted until the other games are built. Returns `{ ok, stars, balance }`.
- `GET /api/me`: her star balance (worked out from history, never stored), owned treats, outfit and unicorn name.
- `GET /api/content/:name`: a content file from `data/` (only names listed in `CONTENT` in `server.js`).
- `GET /api/stats`: kanji tallies per question and the 30 most recent kanji sessions.
- `GET /healthz`: returns `ok`.

## Question format

```json
{"n":1,"lv":1,"q":"[けん]{大会|たいかい}","answer":"県","wrong":["具","見","員"]}
```

- `n` is a unique id. Answer history refers to it, so never renumber or reuse an `n`.
- `lv` is the level.
- In `q`, `[reading]` marks the blank the kanji fills, and `{漢字|よみ}` is a word shown with its furigana.
- `wrong` holds the distractors: kanji that look or sound similar.

## Data

Answer history is an append-only JSONL file. Answer rows carry `game`, `try`, `ms`, `hint` and `stars`; rows from before the unicorn world have none of these and count as kanji answers worth 2 stars when right. Purchases and unicorn changes will be rows in the same file (see `lib/progress.js`). Its path is `HISTORY_FILE`: `/home/exedev/kanji-quiz-data/history.jsonl` on the VM, `var/history.jsonl` locally (gitignored). It lives outside the app folder so deploys never overwrite it. Don't delete or rewrite it: it is Sarina's progress record.

## Design

The app's look is defined in `design/`. **Read `design/README.md` before building or changing any screen**, and follow it.

- `design/README.md`: the style guide (the unicorn world idea, colors, type, shapes, layout, characters, how Eva talks, learning patterns).
- `design/tokens.css`: colors, fonts, sizes and shapes as CSS variables. Use these values; don't invent new ones.
- `design/characters/`: SVGs of the unicorn, Eva the helper robot, the bunny and the star. Reuse them rather than redrawing.
- `design/previews/*.png`: a picture of each designed screen (home, making tens, speedy facts, story time, kanji, star shop).
- `design/screens/*.dc.html`: the source of each designed screen, exported from the design canvas. Reference only: they need the canvas runtime and are not app code. Read them for exact markup, sizes and copy.
- Design canvas (editable): https://claude.ai/artifact/RMQSoV7hWrWvbhxpUve2BE

The short version:

- iPad in landscape (1180 x 820), touch only.
- Home is a unicorn world: Sarina's unicorn under a rainbow, with four places to visit: Math Meadow, Kanji Garden, Story Cottage and the Unicorn Stable. Each place has its own background color.
- One ink color (`#35255A`) for all text and outlines; warm white cards with a 3px outline and big round corners; one deep purple primary button per screen; no gradients, shadows or emoji.
- Fonts: Baloo 2 for headings, numbers and buttons; Nunito for other text; Zen Maru Gothic for Japanese.
- Eva the robot is the helper on every learning screen. Her hints teach the strategy, not the answer, and she never says "wrong".
- Stars are the reward and are spent on the unicorn in the Stable.

The kanji quiz in `public/kanji.html` predates this design and has not been restyled yet (ASC-174).

## Working conventions

- Plan work in Linear (the Sarina App project). Ideas that aren't ready to become tickets go in the Notion page's idea backlog. Michael decides when an idea becomes a ticket.
- The audience is a child: the UI should be visual, encouraging and cute, and text should suit a 3rd grader. Buttons and instructions are in English; kanji practice content is Japanese, with furigana for kanji.
- New screens follow `design/README.md`. When a design decision changes, update `design/` in the same change.
