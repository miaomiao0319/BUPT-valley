import { changedPaths, trackedFiles, report } from './git-check-utils.mjs';
const changed = changedPaths();
const set = new Set(changed);
const tracked = new Set(trackedFiles());
const errors = [], warnings = [];
const substantive = changed.filter(p =>
  (!/\.md$/i.test(p) && /^(apps\/|packages\/|assets-source\/|tools\/|tests\/|deploy\/|\.github\/workflows\/)/.test(p)) ||
  /^(?:package(?:-lock)?\.json|tsconfig.*\.json|eslint\.config\..*|prettier\.config\..*|commitlint\.config\..*|\.gitignore|\.gitattributes|\.env\.example)$/.test(p));
const log = (role, kind) => `docs/06-tracking/${kind}/${role}.md`;
const paired = ['A','B','C','D'].filter(r => ['handoff','AI_DEV_LOG'].every(k => set.has(log(r,k)) && tracked.has(log(r,k))));
if (substantive.length && !paired.length) errors.push('Substantive PR must change both Handoff and AI_DEV_LOG for at least one contributing member.');
const owners = {
  A: /^apps\/web\/(?:src\/(?:app|world|config)\/|public\/assets\/)|^assets-source\/|^tools\/asset-(?:generation|validation)\//,
  B: /^apps\/web\/src\/gameplay\//,
  C: /^apps\/server\/|^apps\/web\/src\/infrastructure\/|^deploy\//,
  D: /^apps\/web\/src\/(?:ui|minigames|styles)\//
};
for (const [role, pattern] of Object.entries(owners)) {
  if (substantive.some(p => pattern.test(p)) && !paired.includes(role)) warnings.push(`Changes touch ${role} ownership without that role's paired records. Review actual contributor and cross-owner approval; do not fabricate another member's log.`);
}
if (substantive.length) {
  for (const role of ['A','B','C','D']) {
    if (['handoff','AI_DEV_LOG'].some(k => set.has(log(role,k))) && !paired.includes(role)) {
      warnings.push(`Only one record changed for ${role}; if ${role} contributed, update both.`);
    }
  }
}
if (changed.some(p => /^apps\/server\/src\/db\/schema\/.*\.ts$/.test(p))) {
  if (!changed.some(p => /^apps\/server\/drizzle\/.*\.sql$/.test(p) && tracked.has(p))) errors.push('DB schema change needs a tracked SQL Migration in the same PR.');
  if (!set.has('docs/02-architecture/DATABASE_DESIGN.md')) errors.push('DB schema change needs DATABASE_DESIGN.md update.');
}
if (changed.some(p => /(^|\/)package\.json$/.test(p)) && !set.has('package-lock.json')) warnings.push('package.json changed; verify root lockfile if dependencies changed.');
report('pr-docs', errors, warnings);
