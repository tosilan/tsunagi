@echo off
chcp 65001 > nul
cd /d "%~dp0"
where node > nul 2>&1
if errorlevel 1 (
  echo Node.js が見つかりません。https://nodejs.org/ja から LTS 版を入れてから、もう一度開いてください。
  pause
  exit /b 1
)
node index.mjs
pause
