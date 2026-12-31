#!/bin/bash
# Mac: ダブルクリックで共有サーバーを起動します
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js が見つかりません。https://nodejs.org/ja から LTS 版を入れてから、もう一度開いてください。"
  read -n 1 -s -r -p "何かキーを押すと閉じます"; exit 1
fi
node index.mjs
