// 手元で組み立てる: node scripts/pack.mjs win|mac|linux [dir]
import { createRequire } from 'node:module'; import fs from 'node:fs'; const { build, Platform, Arch } = createRequire(import.meta.url)('electron-builder');
const [os = process.platform === 'win32' ? 'win' : 'mac', dir] = process.argv.slice(2), P = { win: Platform.WINDOWS, mac: Platform.MAC, linux: Platform.LINUX }[os], arch = os === 'mac' && process.arch === 'arm64' ? Arch.arm64 : Arch.x64, config = JSON.parse(fs.readFileSync('package.json', 'utf8')).build;
const r = await build({ targets: P.createTarget(dir || null, arch), config, publish: 'never' }); console.log(r.filter((f) => !/blockmap|\.yml$/.test(f)).join('\n') || '完了');
