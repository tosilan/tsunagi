# つなぎ — 動画編集アプリ（Windows / Mac）

## 入れ方
- **Windows**: `Tsunagi-1.2.0-win-x64.exe` をダブルクリック。質問なしで入り、デスクトップに「つなぎ」ができて起動します。初回に「WindowsによってPCが保護されました」と出たら「詳細情報」→「実行」を押します（発行元の証明書を付けていないため）。
- **Mac**: このフォルダの `Macにインストール.command` を右クリック→「開く」。必要な部品の取得から「アプリケーション」への登録まで自動で進みます。

## 配信と自動アップデート
配信先は https://github.com/tosilan/tsunagi です。使う人の設定は不要で、最初から有効です。アプリは起動の8秒後と6時間ごとに新しい版を確かめ、裏で自動ダウンロードし、アプリを閉じた時（または通知の「再起動して更新」）に切り替わります。プロジェクトはそのまま引き継がれ、更新の直前の状態が履歴に残ります（設定の「アプリと更新」で止められます）。Mac版はAppleの開発者証明書が無いと無人で置き換えられないため、新しいインストーラーを取得して開くところまで行います。

新しい版を出す手順:
1. [GitHub CLI](https://cli.github.com) を入れて `gh auth login`
2. このフォルダで `npm run release`（`npm run release -- minor` で 1.2.0 など）

GitHub が Windows版とMac版を組み立て、Releases に置きます。証明書を持っている場合は、GitHub の Secrets に `CSC_LINK` と `CSC_KEY_PASSWORD` を登録すると署名されます。

## Web版を Cloudflare Pages に置く
`npm run pages` で `dist/pages` ができます（先に `models/web` が必要。下の「開発」を参照）。置き方は2通りです。
- **手で置く**: Cloudflare のダッシュボードで「Workers & Pages」→「作成」→「Pages」→「アセットをアップロード」を選び、`dist/pages` の中身（配布した `Tsunagi-web-pages.zip`）を入れます。
- **自動で置く**: このリポジトリの Settings → Secrets and variables → Actions に `CLOUDFLARE_API_TOKEN`（Cloudflare Pages の編集権限）と `CLOUDFLARE_ACCOUNT_ID` を登録します。以後 main を更新するたびに、プロジェクト名 `tsunagi` で自動的に置き直されます。

保存データは端末のブラウザに残るため、版を更新してもプロジェクトは消えません。claude.ai 上のWeb版から移る時は、「全データの書き出し」で作ったファイルを Pages 版で読み込みます。

## 開発
`npm ci` → `npm start`。Web版は `npm run web`（`dist/web`）。Web版の自動字幕を組み込むには、先に `python3 scripts/webmodel.py <SenseVoice int8のフォルダ>` で `models/web` を作ります。

全データの書き出し（`.tsunagi`）と共有ファイルは中身が普通のZIPなので、名前を `.zip` に変えれば素材をそのまま取り出せます。

| 場所 | 内容 |
|---|---|
| `src/core` | プロジェクト、保存、キーフレーム、素材、書き出し、共有ファイル |
| `src/render` | WebGL2合成、エフェクト、切り替え、色、文字とテロップ |
| `src/audio` | 再生、速度変更、ノイズ除去、無音・拍の検出、内蔵音源 |
| `src/ai` | 字幕、追跡、手ブレ補正、人物の切り抜き |
| `src/ui` | 画面、タイムライン、設定 |
| `electron` | デスクトップ版、音声認識、アップデート |

## 権利
アプリのコード、エフェクト、切り替え、テロップ・テレビ番組風テロップの設定、効果音、BGMは、このアプリのために書いたものです（実在の局や番組の意匠は使っていません）。効果音ラボ・OtoLogic・DOVA-SYNDROMEなどの素材は同梱せず、各自がサイトから入手してアプリの「マイ素材」に取り込む方式です（各サイトの規約で、音そのものの再配布が禁止されているため）。使っているライブラリ: Mediabunny (MPL-2.0)、MediaPipe Selfie Segmentation (Apache-2.0)、sherpa-onnx (Apache-2.0)、Electron (MIT)、ONNX Runtime Web (MIT)、Lucide (ISC)、Google Fonts 各書体（110書体、SIL OFL 1.1 / Apache 2.0。どれも商用利用可）。自動字幕の認識データ SenseVoice は FunASR Model License で、デスクトップ版は初回利用時に公式の配布元から取得し、Web版はページと一緒に配信して端末内に保存します。
