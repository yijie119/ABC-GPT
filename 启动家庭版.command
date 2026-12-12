#!/bin/zsh
set -eu
cd "$(dirname "$0")"
node_path="$(command -v node || true)"
for candidate in "$node_path" /opt/homebrew/bin/node /usr/local/bin/node /Applications/ChatGPT.app/Contents/Resources/node "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"; do
  if [[ -x "$candidate" ]] && "$candidate" -e "require('node:sqlite')" >/dev/null 2>&1; then
    exec "$candidate" server.mjs --family
  fi
done
echo "需要安装 Node.js 24 后再打开此文件。"
exit 1
