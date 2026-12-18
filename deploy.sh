#!/usr/bin/env bash
# Copy the app to the exe.dev VM and restart the service.
set -euo pipefail
cd "$(dirname "$0")"

VM=sarina-app.exe.xyz
DEST=kanji-quiz

ssh "$VM" "mkdir -p ~/$DEST"
scp -rq server.js package.json lib public data "$VM:~/$DEST/"
scp -q kanji-quiz.service "$VM:/tmp/kanji-quiz.service"
ssh "$VM" 'sudo mv /tmp/kanji-quiz.service /etc/systemd/system/kanji-quiz.service \
  && sudo systemctl daemon-reload \
  && sudo systemctl enable kanji-quiz >/dev/null 2>&1 \
  && sudo systemctl restart kanji-quiz \
  && sleep 1 && systemctl is-active kanji-quiz'

curl -fsS "https://$VM/healthz" && echo " — deployed to https://$VM/"
