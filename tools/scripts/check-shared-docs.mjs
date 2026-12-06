import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { root, git, nul, manifest, trackedFiles, ignoredFiles, privateOrGenerated, report } from './git-check-utils.mjs';

const errors = [];
const tracked = new Set(trackedFiles());
for (const file of manifest.requiredTrackedFiles) {
  const absolute = path.join(root, file);
  if (!existsSync(absolute) || !statSync(absolute).isFile()) errors.push(`Required file missing: ${file}`);
  if (!tracked.has(file)) errors.push(`Required file not tracked/staged: ${file}`);
}
// Include already-tracked files; an ignore rule may otherwise hide future shared additions.
for (const file of ignoredFiles([...new Set([...manifest.requiredTrackedFiles, ...tracked])])) {
  errors.push(`Tracked or mandatory file matches an ignore rule: ${file}`);
}
for (const file of tracked) {
  if (privateOrGenerated(file)) errors.push(`Forbidden tracked private/runtime/generated file: ${file}`);
}
const scope = manifest.requiredTrackedDirectories;
const untracked = nul(git(['ls-files', '--others', '--exclude-standard', '-z', '--', ...scope]));
const ignored = nul(git(['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z', '--', ...scope]));
for (const file of untracked) {
  if (!privateOrGenerated(file)) errors.push(`Untracked formal path (stage or classify before PR): ${file}`);
  else errors.push(`Private/runtime/generated path is not ignored: ${file}`);
}
for (const file of ignored) {
  if (!privateOrGenerated(file)) errors.push(`Unexpected ignored formal path: ${file}`);
}
// Probe known future paths: detect broad ignore even before the first source file is created.
for (const file of ignoredFiles(manifest.requiredPathProbes)) {
  errors.push(`Ignore rule would block a future formal file: ${file}`);
}
report('shared-docs', [...new Set(errors)]);
