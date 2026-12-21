#!/bin/bash
# 配信ページ（GitHub Releases）から最新版を取得して入れる: bash install.sh 所有者/リポジトリ
set -euo pipefail; R=${1:?"使い方: bash install.sh 所有者/リポジトリ"}; A=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64); V=$(curl -fsSL "https://api.github.com/repos/$R/releases/latest" | sed -n 's/.*"tag_name": *"v\([^"]*\)".*/\1/p'); F=$(mktemp -d)/Tsunagi.dmg; curl -fL# "https://github.com/$R/releases/download/v$V/Tsunagi-$V-mac-$A.dmg" -o "$F"; open "$F"; echo "開いた画面で、つなぎを「アプリケーション」へ入れてください。"
