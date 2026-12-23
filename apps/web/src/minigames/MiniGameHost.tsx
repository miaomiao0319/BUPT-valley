import { useSyncExternalStore } from 'react';
import { Game, resultMessage, type GameActivity } from './Game';
import { MiniGameManager } from './MiniGameManager';
import { P1Game } from './P1Game';

export function MiniGameHost({
  manager,
  onActivityChange,
  focusManagedExternally = false,
}: {
  manager: MiniGameManager;
  onActivityChange?: (activity: GameActivity) => void;
  focusManagedExternally?: boolean;
}) {
  useSyncExternalStore(manager.subscribe, manager.getRevision);
  const state = manager.getState();
  const challenge = manager.getChallenge();
  if (!challenge || state === 'created' || state === 'ready' || state === 'disposed') return null;
  const result = manager.getResult();
  if (result && !manager.hasMountedGame())
    return <p role="status">{resultMessage(challenge.gameId, result)}</p>;
  if (challenge.gameId === 'snake' || challenge.gameId === 'word-whack') {
    return (
      <P1Game
        key={challenge.challengeId}
        kind={challenge.gameId}
        seed={challenge.options.seed}
        externalPaused={state === 'paused'}
        challengeId={challenge.challengeId}
        registerRuntime={manager.registerRuntime}
        focusManagedExternally={focusManagedExternally}
        {...(onActivityChange && { onActivityChange })}
        finish={manager.createFinishHandler()}
      />
    );
  }
  return (
    <Game
      key={challenge.challengeId}
      kind={challenge.gameId}
      options={challenge.options}
      externalPaused={state === 'paused'}
      focusManagedExternally={focusManagedExternally}
      challengeId={challenge.challengeId}
      registerRuntime={manager.registerRuntime}
      onActivityChange={onActivityChange}
      finish={manager.createFinishHandler()}
    />
  );
}
