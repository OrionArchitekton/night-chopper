import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const gp = path.join(root, 'graphics/gp01');
function run(args, cwd = root) {
  const result = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
for (const name of ['math','geometry','models','world','renderer','compatibility','app']) run(['--check', `src/${name}.js`], gp);
run(['--check', 'recovery/published-v6.0.0/assets/index-kUT3LAxy.js']);
run(['build.mjs'], gp);
run(['--test', 'tests/graphics.test.mjs'], gp);
run(['--test', 'tests/recovery.test.mjs']);
