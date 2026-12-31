#!/bin/bash
# 共有サーバーの配布用フォルダーと zip を作る（先に node build.mjs server を実行しておく）
set -e
V=$(node -p "require('./package.json').version")
O=dist/tsunagi-server
rm -rf "$O" dist/Tsunagi-Server-$V.zip && mkdir -p "$O"
cp server/index.mjs server/ops.mjs server/README.txt server/start.bat server/start.command server/start.sh "$O/"
node -e "const p=require('./server/package.json');p.version='$V';require('fs').writeFileSync('$O/package.json',JSON.stringify(p,null,2))"
sed -i "s/\$/\r/" "$O/start.bat"
cp -r dist/server "$O/public"
(cd dist && zip -qr -X "Tsunagi-Server-$V.zip" tsunagi-server)
ls -la "dist/Tsunagi-Server-$V.zip"
