# Sarina App — Kanji Quiz

A kanji practice quiz for 3rd grade (漢字のまとめ). Plain Node.js, no dependencies.

## Project links

- **Notion:** [Sarina App](https://app.notion.com/p/Sarina-App-43694d066c1a81b7892dd22f54273daf)
- **Linear:** [Sarina App project](https://linear.app/ascii27/project/sarina-app-ab8eaf58eb38)

## Run locally

```sh
npm start   # http://localhost:8000
```

Questions live in `data/questions.json` and are re-read on every request. Answer history is written to `var/history.jsonl` (or `$HISTORY_FILE`).

## Deploy

```sh
npm run deploy
```

Copies the app to the exe.dev VM `sarina-app.exe.xyz` and restarts the `kanji-quiz` systemd service.
