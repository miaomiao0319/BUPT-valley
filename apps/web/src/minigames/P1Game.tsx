import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { resultMessage, type GameActivity, type GameRuntime, type Result } from './Game';
import { P1_RULES } from '../gameplay/p0';
import { createSnake, gridSize, type SnakeDirection } from './snake';
import { categoryLabels, createWordWhack, roundMs, type WordCategory } from './wordWhack';
import './p1-preview.css';

const directions: Partial<Record<string, SnakeDirection>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

export function P1Game({
  kind,
  seed,
  category,
  externalPaused = false,
  registerRuntime,
  challengeId,
  focusManagedExternally = false,
  onActivityChange,
  finish,
}: {
  kind: 'snake' | 'word-whack';
  seed: number;
  category?: WordCategory;
  externalPaused?: boolean;
  registerRuntime?: (id: string, runtime: GameRuntime) => () => void;
  challengeId?: string;
  focusManagedExternally?: boolean;
  onActivityChange?: (activity: GameActivity) => void;
  finish?: (result: Result) => void;
}) {
  const [game] = useState(() =>
    kind === 'snake' ? createSnake(seed) : createWordWhack(seed, category),
  );
  const [view, setView] = useState<ReturnType<typeof game.snapshot>>(() => game.snapshot());
  const [started, setStarted] = useState(false);
  const gameArea = useRef<HTMLElement>(null);
  const reportedRef = useRef(false);
  function update(action: () => void) {
    action();
    setView(game.snapshot());
  }
  const runtime = useMemo<GameRuntime>(
    () => ({
      readProgress: () => {
        const snapshot = game.snapshot();
        return {
          score: snapshot.score,
          elapsedMs: snapshot.elapsedMs,
          ...('hits' in snapshot && { wordHits: snapshot.hits }),
        };
      },
      stop: ({ status }) => {
        game.finish(status);
        setView(game.snapshot());
      },
    }),
    [game],
  );
  useLayoutEffect(() => {
    if (registerRuntime && challengeId) return registerRuntime(challengeId, runtime);
  }, [challengeId, registerRuntime, runtime]);
  const activity =
    view.phase === 'finished'
      ? 'finished'
      : !started || externalPaused || view.phase === 'paused'
        ? 'paused'
        : 'running';
  useEffect(() => onActivityChange?.(activity), [activity, onActivityChange]);
  useLayoutEffect(() => {
    if (kind === 'snake' && activity === 'running')
      gameArea.current?.focus({ preventScroll: true });
  }, [activity, kind]);
  const status = view.reason;
  const outcome =
    (status === 'completed' && kind === 'snake' && view.score === P1_RULES.snakeTarget) ||
    (status === 'timeout' && kind === 'word-whack' && view.score >= P1_RULES.wordTarget)
      ? 'success'
      : 'failure';
  useEffect(() => {
    if (!finish || reportedRef.current || !status) return;
    reportedRef.current = true;
    finish({ ...runtime.readProgress(), status, outcome });
  }, [finish, outcome, runtime, status]);
  useEffect(() => {
    if (!started || externalPaused || view.phase !== 'running') return;
    let frame: number;
    let previous = performance.now();
    function tick(now: number) {
      if (document.hidden) return;
      try {
        game.advance(Math.max(0, now - previous));
      } catch {
        game.finish('error');
      }
      previous = now;
      const next = game.snapshot();
      setView(next);
      if (next.phase === 'running') frame = requestAnimationFrame(tick);
    }
    function pause() {
      if (focusManagedExternally) return;
      game.pause();
      setView(game.snapshot());
    }
    function visibility() {
      if (document.hidden) pause();
    }
    if (document.hidden) {
      pause();
      return;
    }
    frame = requestAnimationFrame(tick);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [externalPaused, focusManagedExternally, game, started, view.phase]);

  return (
    <section
      ref={gameArea}
      className="p1-game"
      tabIndex={0}
      aria-label="游戏区"
      onKeyDown={(event) => {
        if (
          externalPaused ||
          !started ||
          !('steer' in game) ||
          event.target !== event.currentTarget
        )
          return;
        const direction = directions[event.key];
        if (direction) {
          event.preventDefault();
          game.steer(direction);
        }
      }}
    >
      <div className="p1-telemetry">
        <strong>积分 {view.score}</strong>
        <span>
          {'word' in view
            ? `剩余 ${Math.ceil((roundMs - view.elapsedMs) / 1000)} 秒`
            : `用时 ${Math.floor(view.elapsedMs / 1000)} 秒`}
        </span>
      </div>
      {'body' in view ? (
        <>
          <p>用方向键收集 {P1_RULES.snakeTarget} 个病毒。撞到墙壁、障碍或蛇身时结束。</p>
          <div
            className="p1-snake"
            aria-label="贪吃蛇棋盘"
            onClick={(event) => event.currentTarget.closest('section')?.focus()}
          >
            {Array.from({ length: gridSize ** 2 }, (_, index) => (
              <span
                key={index}
                data-cell={
                  view.body[0] === index
                    ? 'head'
                    : view.body.includes(index)
                      ? 'body'
                      : view.virus === index
                        ? 'virus'
                        : view.obstacles.some((cell) => cell === index)
                          ? 'obstacle'
                          : 'empty'
                }
              />
            ))}
          </div>
        </>
      ) : (
        <>
          <p>
            目标：{categoryLabels[view.category]}。答对 +1 分，点错 −1 分，最低 0 分。计时结束达到{' '}
            {P1_RULES.wordTarget} 分即成功。
          </p>
          <div className="p1-words">
            {Array.from({ length: 9 }, (_, index) => {
              const word = view.word;
              return word?.slot === index && 'hit' in game ? (
                <button
                  key={index}
                  disabled={externalPaused || !started || view.phase !== 'running'}
                  onClick={() => update(() => game.hit(word.id))}
                >
                  {word.label}
                </button>
              ) : (
                <span key={index} aria-hidden="true" />
              );
            })}
          </div>
        </>
      )}
      <div className="p1-actions">
        {!started && view.phase !== 'finished' && (
          <button
            disabled={externalPaused}
            onClick={() => {
              setStarted(true);
              if (kind === 'snake') gameArea.current?.focus({ preventScroll: true });
            }}
          >
            开始挑战
          </button>
        )}
        {started && !externalPaused && view.phase === 'running' && (
          <button onClick={() => update(game.pause)}>暂停</button>
        )}
        {view.phase === 'paused' && (
          <button
            disabled={externalPaused}
            onClick={(event) => {
              if (document.hidden || externalPaused) return;
              update(game.resume);
              event.currentTarget.closest('section')?.focus();
            }}
          >
            继续
          </button>
        )}
        {view.phase !== 'finished' && (
          <button onClick={() => update(() => game.finish('aborted'))}>退出本局</button>
        )}
        {status && (
          <p role="status">
            {resultMessage(kind, { status, outcome, elapsedMs: view.elapsedMs, score: view.score })}
          </p>
        )}
      </div>
    </section>
  );
}
