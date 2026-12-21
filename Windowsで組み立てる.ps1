# 配布済みの Tsunagi-Setup.exe があれば不要です。ソースから自分で作り直したい時に使います
$ErrorActionPreference = 'Stop'; Set-Location $PSScriptRoot
$v = 0; if (Get-Command node -ErrorAction SilentlyContinue) { $v = [int](node -p "process.versions.node.split('.')[0]") }
if ($v -lt 22) { Write-Host 'Node.js を入れています'; winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements; $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }
npm ci --no-fund --no-audit; if ($LASTEXITCODE) { throw '部品の取得に失敗しました' }
npm run dist:win; if ($LASTEXITCODE) { throw '組み立てに失敗しました' }
Start-Process (Get-ChildItem release\Tsunagi-*-win-x64.exe | Select-Object -First 1).FullName
