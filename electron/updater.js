// 自動アップデート: 裏で取得し、次の起動時に切り替える
const { app, shell, net } = require('electron'), fs = require('node:fs'), path = require('node:path');
module.exports = (on, getWin, flush = async () => {}) => {
  const cfg = path.join(process.resourcesPath || '', 'app-update.yml'), usable = app.isPackaged && fs.existsSync(cfg); let up = null, ready = null, timer = null, auto = true; const send = (m) => getWin()?.webContents.send('update', m);
  const boot = () => { if (up || !usable) return up; up = require('electron-updater').autoUpdater; up.autoDownload = true; up.autoInstallOnAppQuit = true; up.on('update-downloaded', (i) => { ready = i.version; send({ ready: true, version: i.version }); }); up.on('error', () => {}); return up; };
  const signed = () => { try { const r = require('node:child_process').spawnSync('/usr/bin/codesign', ['-dv', app.getPath('exe')], { encoding: 'utf8' }); return /TeamIdentifier=(?!not set)\S/.test(r.stderr || ''); } catch { return false; } };
  // 署名のないMac版は置き換えが許可されないため、新しいインストーラーを取得して開く
  async function mac(v) { const y = fs.readFileSync(cfg, 'utf8'), g = (k) => y.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1].trim(), n = `Tsunagi-${v}-mac-${process.arch}.dmg`, r = await net.fetch(`https://github.com/${g('owner')}/${g('repo')}/releases/download/v${v}/${n}`); if (!r.ok) throw Error('HTTP ' + r.status); const f = path.join(app.getPath('downloads'), n); await fs.promises.writeFile(f, Buffer.from(await r.arrayBuffer())); ready = { dmg: f }; send({ ready: true, version: v }); }
  async function check() { const u = boot(); if (!u) return { msg: '更新の配信先がまだ設定されていません（READMEの「配信」をご覧ください）' }; if (ready) return { ready: true, msg: '新しいバージョンの準備ができています' }; const isMac = process.platform === 'darwin' && !signed(); u.autoDownload = !isMac; try { const r = await u.checkForUpdates(), v = r?.updateInfo?.version; if (!v || !r.isUpdateAvailable) return { msg: '最新版です' }; if (isMac) await mac(v); else await r.downloadPromise; return { ready: true, msg: `新しいバージョン ${v} の準備ができました` }; } catch (e) { return { msg: '更新を確認できませんでした。ネット接続を確認してください' }; } }
  on('update-check', check); on('update-install', async () => { await flush(); if (ready?.dmg) { shell.openPath(ready.dmg); setTimeout(() => app.quit(), 800); } else if (ready) up.quitAndInstall(true, true); });
  // 設定なしで最初から有効: 起動8秒後と6時間ごとに確認し、裏で取得。次に閉じた時（または「再起動して更新」）に切り替わる
  const start = () => { clearInterval(timer); timer = null; if (!auto || !usable) return; setTimeout(() => auto && check().catch(() => {}), 8000); timer = setInterval(() => auto && check().catch(() => {}), 6 * 3600e3); };
  on('update-auto', (v) => { const was = auto; auto = v !== false; if (up) up.autoInstallOnAppQuit = auto; if (auto !== was || !timer) start(); });
  app.whenReady().then(start);
};
