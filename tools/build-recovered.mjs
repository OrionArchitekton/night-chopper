import { readFileSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const snapshot = resolve(root, 'recovery/live-v6');
const output = resolve(root, 'dist');
const provenance = JSON.parse(readFileSync(resolve(root, 'recovery/retrieval.json'), 'utf8'));

// Verify every preserved production byte before building. Never modify the snapshot.
for (const file of provenance.files) {
  const data = readFileSync(resolve(snapshot, file.path));
  const actual = createHash('sha256').update(data).digest('hex');
  if (actual !== file.sha256 || data.length !== file.bytes) {
    throw new Error(`Recovery integrity check failed: ${file.path}`);
  }
}

mkdirSync(output, { recursive: true });
for (const file of provenance.files) {
  const dest = resolve(output, file.path);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(resolve(snapshot, file.path), dest);
}

let html = readFileSync(resolve(snapshot, 'index.html'), 'utf8');
// Hosting middleware is not part of the game. Remove only recognized injected code.
html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (all, attributes, body) => {
  if (/\bsrc\s*=/.test(attributes)) return all;
  if (body.includes('__CF$cv$params') || body.includes('challenge-platform')) return '';
  return all;
});
// No font binaries are distributed in this recovery. Use existing system fallbacks.
html = html.replace(/<link\b[^>]*href=["'][^"']*\/fonts\/[^"']*["'][^>]*>/gi, '');
html = html.replace(/((?:src|href)=["'])\/(assets\/|icon\.svg|manifest\.webmanifest)/g, '$1./$2');
writeFileSync(resolve(output, 'index.html'), html);
for (const file of provenance.files.filter(f => f.path.endsWith('.css'))) {
  const css = readFileSync(resolve(snapshot, file.path), 'utf8')
    .replace(/@font-face\s*\{[^}]*\}/gi, '');
  writeFileSync(resolve(output, file.path), css);
}

console.log('Portable V6.0.0 runtime built in dist/. Gameplay JavaScript is byte-identical to the live snapshot.');
console.log('Only hosting injection, font loading, and local asset paths are adjusted. No deployment performed.');
