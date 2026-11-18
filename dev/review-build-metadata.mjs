// Review-only source provenance. Hash the actual production inputs, including
// untracked art, so a dirty candidate is never represented as an exact commit.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export async function createReviewBuildMetadata(directory) {
  const root = resolve(directory);
  const git = args => execFileSync('git', args, {cwd:root, encoding:'utf8'}).trim();
  const files = [];
  async function collect(relative) {
    let entries;
    try { entries = await readdir(join(root, relative), {withFileTypes:true}); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    for (const entry of entries) {
      const path = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await collect(path);
      else if (entry.isFile()) files.push(path);
      else throw new Error(`Review production input is not a regular file: ${path}`);
    }
  }
  await collect('src');
  await collect('public');
  for (const entry of await readdir(root, {withFileTypes:true})) {
    if (entry.isFile() && (entry.name === 'index.html' || /^package.*\.json$/.test(entry.name) || /^vite\.config\./.test(entry.name))) files.push(entry.name);
  }
  files.sort();
  const hash = createHash('sha256');
  for (const file of files) {
    const contents = await readFile(join(root, file));
    hash.update(file).update('\0').update(String(contents.length)).update('\0').update(contents);
  }
  const gitStatus = git(['status', '--porcelain=v1', '--untracked-files=all']);
  const productionStatus = git(['status', '--porcelain=v1', '--untracked-files=all', '--',
    'src', 'public', 'index.html', 'package*.json', 'vite.config.*']);
  return {
    gitHead:git(['rev-parse', 'HEAD']), gitBranch:git(['branch', '--show-current']),
    gitDirty:Boolean(gitStatus), productionDirty:Boolean(productionStatus),
    productionInputHash:hash.digest('hex'), hashAlgorithm:'sha256-path-size-content-v1',
    productionInputCount:files.length, productionInputs:files,
    generatedAt:new Date().toISOString()
  };
}
