import { useEffect, useRef, useState } from 'react';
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
}: {
  kind: 'snake' | 'word-whack';
  seed: number;
  category?: WordCategory;
}) {
  const [game] = useState(() =>
    kind === 'snake' ? createSnake(seed) : createWordWhack(seed, category),
  );
  const [view, setView] = useState<ReturnType<typeof game.snapshot>>(() => game.snapshot());
  const [started, setStarted] = useState(false);
  const gameArea = useRef<HTMLElement>(null);
  function update(action: () => void) {
    action();
    setView(game.snapshot());
  }
  useEffect(() => {
    if (!started || view.phase !== 'running') return;
    let frame: number;
    let previous = performance.now();
    function tick(now: number) {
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
  }, [game, started, view.phase]);

  return (
    <section
      ref={gameArea}
      className="p1-game"
      tabIndex={0}
      aria-label="游戏区"
      onKeyDown={(event) => {
        if (!started || !('steer' in game) || event.target !== event.currentTarget) return;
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
          <p>开始后用方向键移动。收集亮黄病毒，避开墙壁、障碍和蛇身。</p>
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
          <p>目标：{categoryLabels[view.category]}。答对 +2 分，点错 −1 分。</p>
          <div className="p1-words">
            {Array.from({ length: 9 }, (_, index) => {
              const word = view.word;
              return word?.slot === index && 'hit' in game ? (
                <button
                  key={index}
                  disabled={!started || view.phase !== 'running'}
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
            onClick={() => {
              setStarted(true);
              if (kind === 'snake') gameArea.current?.focus({ preventScroll: true });
            }}
          >
            开始挑战
          </button>
        )}
        {started && view.phase === 'running' && (
          <button onClick={() => update(game.pause)}>暂停</button>
        )}
        {view.phase === 'paused' && (
          <button
            onClick={(event) => {
              if (document.hidden) return;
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
        {view.reason && (
          <p role="status">
            {
              {
                completed: '本局结束',
                timeout: '时间到',
                aborted: '已退出',
                error: '发生异常，本局已终止',
              }[view.reason]
            }
          </p>
        )}
      </div>
    </section>
  );
}
