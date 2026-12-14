import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from '../frontend/node_modules/jszip/lib/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const zip = new JSZip();
const paths = [...new Set(git('ls-files', '--cached', '--others', '--exclude-standard', '-z').toString('utf8').split('\0').filter(Boolean))];
const manifest = [];
for (const relative of paths) {
  if (relative.startsWith('archives/')) continue;
  let contents;
  try { contents = await readFile(path.join(root, relative)); }
  catch (error) { if (error.code === 'ENOENT') continue; throw error; }
  zip.file(`workspace/${relative}`, contents);
  manifest.push({ path: relative, bytes: contents.length, sha256: createHash('sha256').update(contents).digest('hex') });
}
zip.file('manifest.json', JSON.stringify(manifest, null, 2));
zip.file('HEAD.txt', git('rev-parse', 'HEAD'));
zip.file('changes.patch', git('diff', '--binary', 'HEAD'));
zip.file('status.txt', git('-c', 'core.quotepath=false', 'status', '--short'));
zip.file('RESTORE.txt', 'Local source snapshot. Extract workspace/ into a separate directory to inspect or recover files. The existing Git history remains in the original checkout. Ignored .env, databases, uploads and runtime files are deliberately excluded. Do not overwrite a running checkout blindly.\n');
const directory = path.join(root, 'archives', 'snapshots');
await mkdir(directory, { recursive: true });
const target = path.join(directory, `${new Date().toISOString().replace(/[:.]/g, '-')}.zip`);
const data = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
await writeFile(target, data, { flag: 'wx' });
// Verify the archive before presenting it as a recovery point.
const verified = await JSZip.loadAsync(await readFile(target), { checkCRC32: true });
if (manifest.some(item => !verified.file(`workspace/${item.path}`))) throw new Error('Incomplete snapshot');
console.log(JSON.stringify({ path: target, files: manifest.length, bytes: data.length }));
