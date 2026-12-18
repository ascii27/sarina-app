# Sarina App

A learning app for a 3rd grader, set in a unicorn world: math tricks, kanji, stories and spelling, with stars to spend on her unicorn. Plain Node.js, no dependencies, no build step. See `CLAUDE.md` for the layout and `design/README.md` for the look.

## Project links

- **Notion:** [Sarina App](https://app.notion.com/p/Sarina-App-43694d066c1a81b7892dd22f54273daf)
- **Linear:** [Sarina App project](https://linear.app/ascii27/project/sarina-app-ab8eaf58eb38)

## Run locally

```sh
npm start   # http://localhost:8000
```

Content lives in `data/*.json` and is re-read on every request. Answer history is written to `var/history.jsonl` (or `$HISTORY_FILE`).

## Deploy

```sh
npm run deploy
```

Copies the app to the exe.dev VM `sarina-app.exe.xyz` and restarts the `kanji-quiz` systemd service.
