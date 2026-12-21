#!/bin/bash
# つなぎ を自動で組み立てて「アプリケーション」に入れます（初回は5〜10分ほど）
set -euo pipefail; cd "$(dirname "$0")"; echo "つなぎ を準備しています。この画面は閉じないでください。"
need=22; have=$(command -v node >/dev/null 2>&1 && node -p 'process.versions.node.split(".")[0]' || echo 0)
if [ "$have" -lt $need ]; then
  A=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64); B=https://nodejs.org/dist/latest-v22.x; mkdir -p .node; echo "1/4 必要な部品（Node.js）を取得"; curl -fsSL "$B/SHASUMS256.txt" -o .node/sums; F=$(grep "darwin-$A.tar.gz" .node/sums | awk '{print $2}')
  curl -fL# "$B/$F" -o ".node/$F"; (cd .node && grep " $F\$" sums | shasum -a 256 -c - >/dev/null) || { echo "取得したファイルが正しくありません。もう一度お試しください。"; exit 1; }; tar xzf ".node/$F" -C .node --strip-components 1; export PATH="$PWD/.node/bin:$PATH"
fi
echo "2/4 ライブラリを取得"; npm ci --no-fund --no-audit --loglevel=error; echo "3/4 アプリを組み立て"; node build.mjs desktop >/dev/null; node scripts/pack.mjs mac dir >/dev/null
APP=$(ls -d release/mac*/Tsunagi.app | head -1); D=/Applications; [ -w "$D" ] || { D="$HOME/Applications"; mkdir -p "$D"; }; echo "4/4 $D へ入れています"; osascript -e 'quit app "Tsunagi"' >/dev/null 2>&1 || true; ditto "$APP" "$D/Tsunagi.app.new"; rm -rf "$D/Tsunagi.app"; mv "$D/Tsunagi.app.new" "$D/Tsunagi.app"; open "$D/Tsunagi.app"; echo "完了しました。この画面は閉じて大丈夫です。"
