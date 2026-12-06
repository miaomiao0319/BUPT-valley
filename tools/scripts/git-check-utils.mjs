import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

function run(args, input, acceptable = [0], cwd = process.cwd()) {
  const result = spawnSync('git', args, { cwd, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.error || !acceptable.includes(result.status)) {
    throw new Error(`git ${args.join(' ')} failed: ${result.error?.message || result.stderr || result.status}`);
  }
  return result.stdout;
}
export const root = run(['rev-parse', '--show-toplevel']).trim();
export const git = (args, input, acceptable) => run(args, input, acceptable, root);
export const nul = (value) => value.split('\0').filter(Boolean);
export const manifest = JSON.parse(readFileSync(path.join(root, 'tools/config/shared-docs-manifest.json'), 'utf8'));
export const trackedFiles = () => nul(git(['ls-files', '--cached', '-z']));
export function ignoredFiles(files) {
  if (!files.length) return [];
  return nul(git(['check-ignore', '--no-index', '-z', '--stdin'], files.join('\0') + '\0', [0, 1]));
}
export function privateOrGenerated(p) {
  const parts = p.split('/').filter(Boolean);
  const name = parts.at(-1) ?? '';
  if (parts.some(x => ['.local-ai','.codex-local','node_modules','dist','coverage','playwright-report','test-results','.vite','.cache','__pycache__','.venv'].includes(x))) return true;
  if (/^(?:data|backups|runtime-saves)(?:\/|$)/.test(p) || /^apps\/server\/(?:data|backups)(?:\/|$)/.test(p)) return true;
  if (/^\.env(?:\.|$)/.test(name) && name !== '.env.example') return true;
  if (/\.(?:db|sqlite|sqlite3)(?:-(?:wal|shm|journal))?$/i.test(name)) return true;
  return /\.(?:pem|key|p12|pfx|pyc|tsbuildinfo|blend1|blend2|log|tmp)$/i.test(name) || ['.DS_Store','Thumbs.db'].includes(name);
}
export function changedPaths() {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== '--base' || !args[1] || args[1].startsWith('-')) {
    throw new Error('Usage: node <script>.mjs --base <base-ref-or-sha>');
  }
  const base = git(['rev-parse', '--verify', '--end-of-options', `${args[1]}^{commit}`]).trim();
  const mergeBase = git(['merge-base', base, 'HEAD']).trim();
  return nul(git(['diff', '--name-only', '--no-renames', '-z', mergeBase, 'HEAD', '--']));
}
export function report(label, errors, warnings = []) {
  for (const warning of warnings) console.warn(`WARN: ${warning}`);
  for (const error of errors) console.error(`ERROR: ${error}`);
  console.log(`${label}: ${errors.length ? 'FAIL' : 'PASS'} (${errors.length} errors, ${warnings.length} warnings)`);
  if (errors.length) process.exitCode = 1;
}
