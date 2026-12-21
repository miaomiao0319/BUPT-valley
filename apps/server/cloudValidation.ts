import { registerHooks } from 'node:module';
import type { CloudSnapshot } from './cloudSaveRepository.ts';

const gameplayRoot = new URL('../web/src/gameplay/', import.meta.url).href;

// The current gameplay implementation uses .js specifiers for TypeScript sources.
// Restrict resolution to that existing pure module and unregister after loading.
export async function loadGameplayValidation() {
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        context.parentURL?.startsWith(gameplayRoot) &&
        specifier.startsWith('.') &&
        specifier.endsWith('.js')
      ) {
        const resolved = new URL(specifier, context.parentURL);
        if (resolved.href.startsWith(gameplayRoot)) {
          return nextResolve(specifier.slice(0, -3) + '.ts', context);
        }
      }
      return nextResolve(specifier, context);
    },
  });
  try {
    return await import('../web/src/gameplay/p0/index.ts');
  } finally {
    hooks.deregister();
  }
}

function plain(value: unknown): value is Record<string, unknown> {
  return (
    value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
  );
}

export async function createPlaytestCloudValidator() {
  const { validateSnapshot } = await loadGameplayValidation();
  return (input: unknown): input is CloudSnapshot => {
    if (
      !plain(input) ||
      Object.keys(input).some(
        (key) => !['schemaVersion', 'contentVersion', 'world', 'game', 'appWriteId'].includes(key),
      ) ||
      ('appWriteId' in input &&
        (typeof input.appWriteId !== 'string' ||
          !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
            input.appWriteId,
          ))) ||
      input.schemaVersion !== 1 ||
      input.contentVersion !== 'integration-playtest-1' ||
      !plain(input.world)
    )
      return false;
    const { world } = input;
    if (
      Object.keys(world).length !== 3 ||
      world.sceneId !== 'shahe-campus' ||
      typeof world.rotationY !== 'number' ||
      !Number.isFinite(world.rotationY) ||
      !Array.isArray(world.position) ||
      world.position.length !== 3 ||
      !world.position.every((n: unknown) => typeof n === 'number' && Number.isFinite(n))
    )
      return false;
    const [x, y, z] = world.position as number[];
    // Current A flat-campus dimensions. A still performs exact collision checks when restoring.
    if (Math.abs(x!) > 162.2 || Math.abs(z!) > 104.2 || y! < 0.63 || y! > 0.83) return false;
    return validateSnapshot(input.game).ok;
  };
}
