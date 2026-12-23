import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { classic2048, createSession, seededRandom, type Direction } from './game2048';
import { createRunnerSession, DEFAULT_RUNNER_CONFIG, seededRandom as runnerRandom } from './runner';
import './Game.css';

// Local prototype only: not the team's formal result contract.
export type Result = {
  outcome: 'success' | 'failure';
  status: 'completed' | 'timeout' | 'aborted' | 'error';
  elapsedMs: number;
  score: number;
  wordHits?: readonly boolean[];
};
export type GameProgress = Pick<Result, 'score' | 'elapsedMs' | 'wordHits'>;
export interface GameRuntime {
  readProgress(): GameProgress;
  stop(result: Result): void;
}
export type GameActivity = 'running' | 'paused' | 'finished';

export function resultMessage(kind: '2048' | 'runner' | 'snake' | 'word-whack', result: Result) {
  if (result.status === 'aborted') return '挑战已退出。';
  if (result.status === 'error') return '挑战因技术异常结束。';
  if (kind === '2048')
    return result.outcome === 'success'
      ? '挑战成功，已合成目标方块。'
      : '挑战失败，已无可移动的方块。';
  if (kind === 'snake')
    return result.outcome === 'success'
      ? '挑战成功，已清除目标病毒。'
      : '挑战失败，碰到墙壁、障碍或蛇身。';
  if (kind === 'word-whack')
    return result.outcome === 'success'
      ? '挑战成功，英语单词识别达标。'
      : '挑战失败，计时结束时未达到目标分数。';
  return result.outcome === 'success' ? '挑战成功，已坚持至计时结束。' : '挑战失败，碰到障碍物。';
}
export type Options = {
  seed: number;
  target: number;
  initial: number;
  count: number;
  weight2: number;
  weight4: number;
  duration: number;
  speed: number;
  minHeight: number;
  maxHeight: number;
  minGap: number;
  maxGap: number;
};
export const defaults: Options = {
  seed: 1,
  target: 2048,
  initial: 2,
  count: 1,
  weight2: 90,
  weight4: 10,
  duration: 45,
  speed: 240,
  minHeight: 20,
  maxHeight: 45,
  minGap: 450,
  maxGap: 600,
};
export function config2048(o: Options) {
  return {
    ...classic2048,
    targetTile: o.target,
    initialTileCount: o.initial,
    spawnCountPerMove: o.count,
    spawnValues: [
      { value: 2, weight: o.weight2 },
      { value: 4, weight: o.weight4 },
    ],
  };
}
export function configRunner(o: Options) {
  return {
    ...DEFAULT_RUNNER_CONFIG,
    durationSeconds: o.duration,
    obstacleSpeed: o.speed,
    minHeight: o.minHeight,
    maxHeight: o.maxHeight,
    minGap: o.minGap,
    maxGap: o.maxGap,
  };
}
export function Game({
  kind,
  options,
  finish,
  externalPaused = false,
  challengeId,
  registerRuntime,
  onActivityChange,
  focusManagedExternally = false,
}: {
  kind: '2048' | 'runner';
  options: Options;
  finish: (r: Result) => void;
  externalPaused?: boolean;
  challengeId?: string;
  registerRuntime?: (challengeId: string, runtime: GameRuntime) => () => void;
  onActivityChange?: (activity: GameActivity) => void;
  focusManagedExternally?: boolean;
}) {
  const [fixedOptions] = useState(() => ({ ...options }));
  const optionsSnapshot = fixedOptions;
  const [session] = useState(() => {
    try {
      return {
        game:
          kind === '2048'
            ? createSession(config2048(optionsSnapshot), seededRandom(optionsSnapshot.seed))
            : null,
        runner:
          kind === 'runner'
            ? createRunnerSession(configRunner(optionsSnapshot), runnerRandom(optionsSnapshot.seed))
            : null,
        error: false,
      };
    } catch {
      return { game: null, runner: null, error: true };
    }
  });
  const { game, runner } = session;
  const [board, setBoard] = useState(() => game?.snapshot());
  const [snapshot, setSnapshot] = useState(() => runner?.snapshot());
  const [paused, setPaused] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const container = useRef<HTMLElement>(null);
  const pausedBeforeConfirm = useRef(false);
  const lostFocus = useRef(false);
  const progress = useRef<GameProgress>({ score: 0, elapsedMs: 0 });
  const clockStart = useRef<number | null>(null);
  const last = useRef<number | null>(null);
  const ended = useRef(false);
  const finishRef = useRef(finish);
  useLayoutEffect(() => {
    finishRef.current = finish;
  }, [finish]);
  const blocked = paused || confirm || externalPaused;
  const runtime = useMemo<GameRuntime>(
    () => ({
      readProgress() {
        const activeMs =
          clockStart.current === null ? 0 : Math.max(0, performance.now() - clockStart.current);
        return { score: progress.current.score, elapsedMs: progress.current.elapsedMs + activeMs };
      },
      stop(value) {
        ended.current = true;
        clockStart.current = null;
        progress.current = { score: value.score, elapsedMs: value.elapsedMs };
        if (value.status === 'aborted' || value.status === 'error') {
          game?.abort();
          runner?.abort();
        }
        setResult(value);
      },
    }),
    [game, runner],
  );
  useLayoutEffect(() => {
    if (challengeId) return registerRuntime?.(challengeId, runtime);
  }, [challengeId, registerRuntime, runtime]);
  useLayoutEffect(() => {
    if (!game || blocked || ended.current) return;
    clockStart.current = performance.now();
    return () => {
      progress.current = runtime.readProgress();
      clockStart.current = null;
    };
  }, [game, blocked, result, runtime]);
  const end = useCallback(
    (status: Result['status'], outcome: Result['outcome']) => {
      if (ended.current) return;
      const value = { status, outcome, ...runtime.readProgress() };
      runtime.stop(value);
      finishRef.current(value);
    },
    [runtime],
  );
  const activity = result ? 'finished' : blocked ? 'paused' : 'running';
  useEffect(() => onActivityChange?.(activity), [activity, onActivityChange]);
  useEffect(() => {
    container.current?.focus({ preventScroll: true });
  }, []);
  const wasExternallyPaused = useRef(externalPaused);
  useLayoutEffect(() => {
    const resuming = wasExternallyPaused.current && !externalPaused;
    wasExternallyPaused.current = externalPaused;
    if (focusManagedExternally && resuming && !paused && !confirm && !ended.current) {
      container.current?.focus({ preventScroll: true });
    }
  }, [externalPaused, focusManagedExternally, paused, confirm]);
  useEffect(() => {
    last.current = null;
    if (ended.current) return;
    if (blocked) {
      runner?.pause();
      runner?.keyUp();
    } else runner?.resume();
  }, [blocked, runner]);
  useEffect(() => {
    let frame = 0;
    let active = true;
    if (result) return;
    function updateBoard() {
      const s = game?.snapshot();
      if (!s) return;
      progress.current.score = s.score;
      setBoard(s);
      if (s.status === 'won') end('completed', 'success');
      else if (s.status === 'lost') end('completed', 'failure');
    }
    function pause() {
      last.current = null;
      runner?.pause();
      setPaused(true);
    }
    function blur() {
      lostFocus.current = true;
      if (focusManagedExternally) {
        last.current = null;
        runner?.pause();
      } else pause();
      runner?.keyUp();
    }
    function keydown(e: KeyboardEvent) {
      if (ended.current || blocked) return;
      if (
        !container.current?.contains(document.activeElement) ||
        e.target instanceof HTMLButtonElement ||
        e.target instanceof HTMLInputElement
      )
        return;
      const dirs: Record<string, Direction> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
      };
      try {
        if (game && dirs[e.key]) {
          e.preventDefault();
          game.move(dirs[e.key]);
          updateBoard();
        } else if (runner && e.code === 'Space') {
          e.preventDefault();
          if (!e.repeat) runner.keyDown();
        }
      } catch {
        end('error', 'failure');
      }
    }
    function keyup(e: KeyboardEvent) {
      if (e.code === 'Space') runner?.keyUp();
    }
    function visibility() {
      if (document.hidden) blur();
    }
    if (session.error) end('error', 'failure');
    function tick(now: number) {
      if (!active || ended.current) return;
      if (!blocked) {
        const dt = last.current === null ? 0 : Math.max(0, (now - last.current) / 1000);
        last.current = now;
        try {
          if (runner) {
            const s = runner.update(dt);
            progress.current = { score: s.passed, elapsedMs: s.elapsed * 1000 };
            setSnapshot(s);
            const ctx = canvas.current?.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, 800, 220);
              ctx.strokeStyle = '#252525';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(0, 180);
              ctx.lineTo(800, 180);
              const x = optionsSnapshot
                ? DEFAULT_RUNNER_CONFIG.playerX + DEFAULT_RUNNER_CONFIG.playerWidth / 2
                : 70;
              const y = 180 - s.height;
              ctx.moveTo(x + 8, y - 52);
              ctx.arc(x, y - 52, 8, 0, Math.PI * 2);
              ctx.moveTo(x, y - 44);
              ctx.lineTo(x, y - 20);
              ctx.moveTo(x - 12, y - 35);
              ctx.lineTo(x + 12, y - 35);
              ctx.moveTo(x, y - 20);
              ctx.lineTo(x - 10, y);
              ctx.moveTo(x, y - 20);
              ctx.lineTo(x + 10, y);
              ctx.stroke();
              ctx.fillStyle = '#222';
              s.obstacles.forEach((o) => ctx.fillRect(o.x, 180 - o.height, o.width, o.height));
            }
            if (s.status === 'won') end('timeout', 'success');
            else if (s.status === 'collided') end('completed', 'failure');
          }
        } catch {
          end('error', 'failure');
        }
      } else last.current = null;
      if (!ended.current && !blocked && runner) frame = requestAnimationFrame(tick);
    }
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    updateBoard();
    if (runner && !blocked && !ended.current) frame = requestAnimationFrame(tick);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
      last.current = null;
    };
  }, [game, runner, blocked, optionsSnapshot, result, session.error, end, focusManagedExternally]);
  function toggle() {
    if (ended.current || externalPaused || confirm) return;
    last.current = null;
    setPaused(!paused);
    container.current?.focus();
  }
  function focusPlayArea(event: React.PointerEvent<HTMLElement>) {
    const control =
      event.target instanceof Element
        ? event.target.closest(
            'button, input, select, textarea, a[href], [contenteditable], [tabindex]',
          )
        : null;
    if (confirm || (control && control !== event.currentTarget)) return;
    event.preventDefault();
    container.current?.focus({ preventScroll: true });
  }
  return (
    <section
      className="minigame"
      ref={container}
      tabIndex={-1}
      onPointerDown={focusPlayArea}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget) &&
          !(focusManagedExternally && externalPaused)
        ) {
          lostFocus.current = true;
          last.current = null;
          runner?.pause();
          runner?.keyUp();
          setPaused(true);
        }
      }}
    >
      <h2>{kind === '2048' ? '2048 · 高等数学课堂挑战' : '火柴人跑酷 · 体育课堂挑战'}</h2>
      {kind === '2048' ? (
        <>
          <p>
            累计积分：{board?.score ?? 0} / 最大方块：{Math.max(0, ...(board?.board.flat() ?? []))}{' '}
            / 目标方块：{optionsSnapshot.target}
          </p>
          <p>挑战目标：合成一个{optionsSnapshot.target}方块</p>
          <div className="grid">
            {board?.board.flat().map((n, i) => (
              <div className={`tile tile-${n}`} key={i}>
                {n || ''}
              </div>
            ))}
          </div>
          <p>方向键移动</p>
        </>
      ) : (
        <>
          <p>
            剩余 {Math.max(0, optionsSnapshot.duration - (snapshot?.elapsed ?? 0)).toFixed(1)} 秒 /
            已越过 {snapshot?.passed ?? 0}
          </p>
          <canvas ref={canvas} width={800} height={220} aria-label="跑酷游戏画面" />
          <p>
            <kbd>Space</kbd> 按空格键跳跃，坚持至计时结束即可成功。
          </p>
        </>
      )}
      {result ? (
        <p role="status">{resultMessage(kind, result)}</p>
      ) : (
        <>
          <button disabled={confirm || externalPaused} onClick={toggle}>
            {paused ? '继续' : '暂停'}
          </button>
          <button
            onClick={() => {
              pausedBeforeConfirm.current = paused;
              lostFocus.current = false;
              runner?.pause();
              runner?.keyUp();
              setPaused(true);
              setConfirm(true);
            }}
            disabled={confirm}
          >
            退出挑战
          </button>
          {confirm && (
            <div role="dialog" aria-label="确认退出">
              <p>确认退出？退出视为失败。</p>
              <button onClick={() => end('aborted', 'failure')}>确认退出</button>
              <button
                onClick={() => {
                  setConfirm(false);
                  if (!pausedBeforeConfirm.current && !lostFocus.current) {
                    last.current = null;
                    setPaused(false);
                  }
                  container.current?.focus();
                }}
              >
                取消
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
