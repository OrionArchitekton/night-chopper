// Development review only. Baseline and candidate may share node_modules, but
// must never share Vite's optimized-dependency cache while running side by side.
import { mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { basename, resolve } from 'node:path';
import project from '../vite.config.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const name = basename(root);
export default mergeConfig(project, {
  root,
  cacheDir: resolve(root, '..', 'review-cache', name),
  server: { host: '127.0.0.1', port: name === 'baseline' ? 3100 : 3101, strictPort: true }
});
