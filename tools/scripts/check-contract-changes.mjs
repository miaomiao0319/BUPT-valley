import { changedPaths, trackedFiles, report } from './git-check-utils.mjs';
const changed = changedPaths();
const tracked = new Set(trackedFiles());
const sources = changed.filter(p => /^packages\/contracts\/src\//.test(p) && !/\.md$/i.test(p));
const docs = changed.filter(p => /^docs\/03-contracts\/.*\.md$/.test(p) && tracked.has(p));
const errors = [], warnings = [];
const mapping = {
  state: ['GAME_STATE'], world: ['WORLD_INTERFACE'], gameplay: ['GAMEPLAY_INTERFACE'],
  application: ['APPLICATION_INTERFACE','UI_INTERFACE'], minigames: ['MINIGAME_INTERFACE'],
  save: ['SAVE_SCHEMA','PERSISTENCE_INTERFACE'], events: ['EVENT_CONTRACT'],
  api: ['API_CONTRACT','ERROR_CODES'], websocket: ['WEBSOCKET_PROTOCOL'],
  common: ['ERROR_CODES','GAME_STATE','WORLD_INTERFACE','README']
};
if (sources.length) {
  if (!docs.length) errors.push('Shared contracts source changed without any contract documentation update.');
  const areas = new Set(sources.map(p => p.split('/')[3]).filter(x => Object.hasOwn(mapping, x)));
  for (const area of areas) {
    if (!mapping[area].some(n => docs.includes(`docs/03-contracts/${n}.md`))) errors.push(`Contract area ${area} needs related documentation (${mapping[area].join(' or ')}).`);
  }
  if (!changed.some(p => /(?:\.(?:test|spec)\.[cm]?[jt]sx?$|^tests\/(?:fixtures|integration|e2e)\/)/.test(p))) warnings.push('No test or fixture diff for shared contract change. Review regression evidence and approved N/A rationale.');
  warnings.push('A and every affected owner must approve contract changes; code/doc diffs alone cannot prove approval or semantic compatibility.');
}
report('contract-changes', errors, warnings);
