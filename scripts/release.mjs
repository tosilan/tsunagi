// 使い方: npm run release            → 1.0.0 → 1.0.1 にして配信
//         npm run release -- minor   → 1.1.0    （major も可）
import { execFileSync as x } from 'node:child_process'; import fs from 'node:fs'; const run = (c, ...a) => x(c, a, { stdio: 'inherit' }), out = (c, ...a) => { try { return x(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
if (!out('gh', 'auth', 'status', '--active') && !out('gh', 'auth', 'token')) { console.log('先に GitHub CLI を入れて「gh auth login」でサインインしてください: https://cli.github.com'); process.exit(1); }
if (!fs.existsSync('.git')) { run('git', 'init', '-b', 'main'); } const first = !out('git', 'remote', 'get-url', 'origin'); run('git', 'add', '-A'); if (out('git', 'status', '--porcelain')) run('git', 'commit', '-m', '更新');
if (first) run('git', 'remote', 'add', 'origin', 'https://github.com/tosilan/tsunagi.git');
const tags = out('git', 'tag'); if (tags) run('npm', 'version', process.argv[2] || 'patch', '-m', 'v%s'); else run('git', 'tag', 'v' + JSON.parse(fs.readFileSync('package.json')).version);
run('git', 'push', 'origin', 'HEAD', '--tags'); console.log('GitHub が Windows版と Mac版を作り始めました。10〜15分ほどで、使っている全員のアプリに自動で届きます。');
