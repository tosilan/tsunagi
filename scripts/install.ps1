# 配信ページから最新版を取得して入れる: ./install.ps1 所有者/リポジトリ
param([Parameter(Mandatory)][string]$Repo); $ErrorActionPreference = 'Stop'; $r = Invoke-RestMethod "https://api.github.com/repos/$Repo/releases/latest"; $a = $r.assets | Where-Object name -like '*win-x64.exe' | Select-Object -First 1; $f = Join-Path $env:TEMP $a.name; Invoke-WebRequest $a.browser_download_url -OutFile $f; Start-Process $f
