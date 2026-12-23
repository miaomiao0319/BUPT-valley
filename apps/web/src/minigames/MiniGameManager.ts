import {
  defaults,
  config2048,
  configRunner,
  type GameProgress,
  type GameRuntime,
  type Options,
  type Result,
} from './Game';
import { P1_RULES, wordScore, type P1ChallengeConfig } from '../gameplay/p0';
import { seededRandom as seed2048, validateConfig } from './game2048';
import { seededRandom as seedRunner, validateRunnerConfig } from './runner';

// Provisional D-only adapter. This is not the team's frozen public contract.
export interface Challenge {
  challengeId: string;
  courseId: string;
  courseSessionId: string;
  gameId: '2048' | 'runner' | 'snake' | 'word-whack';
  options: Options;
}
export type ChallengeResult = Result & {
  challengeId: string;
  courseId: string;
  courseSessionId: string;
  gameId: Challenge['gameId'];
  score: number;
};
export type ManagerState = 'created' | 'ready' | 'running' | 'paused' | 'finished' | 'disposed';

function validResult(gameId: Challenge['gameId'], result: Result) {
  if (
    !result ||
    !Number.isSafeInteger(result.score) ||
    result.score < 0 ||
    !Number.isFinite(result.elapsedMs) ||
    result.elapsedMs < 0
  )
    return false;
  if (gameId === 'snake' || gameId === 'word-whack') {
    const elapsed = Math.round(result.elapsedMs);
    const word = gameId === 'word-whack';
    const limit = P1_RULES.wordSeconds * 1000;
    const interrupted = result.status === 'aborted' || result.status === 'error';
    if (word) {
      const hits = result.wordHits ?? (interrupted && result.score === 0 ? [] : null);
      if (
        !hits ||
        elapsed > limit ||
        hits.length > Math.min(P1_RULES.wordSeconds, 1 + Math.floor(elapsed / 1000))
      )
        return false;
      const checked = wordScore(hits);
      if (!checked.ok || checked.data !== result.score) return false;
    } else if (result.score > Math.min(P1_RULES.snakeTarget, Math.floor(elapsed / 150)))
      return false;
    if (interrupted) return result.outcome === 'failure';
    const terminal = word
      ? result.status === 'timeout' && elapsed === limit
      : result.status === 'completed' && elapsed >= 150;
    return (
      terminal &&
      (result.outcome === 'success') ===
        result.score >= (word ? P1_RULES.wordTarget : P1_RULES.snakeTarget)
    );
  }
  if (result.outcome === 'failure')
    return ['aborted', 'error', 'completed'].includes(result.status);
  return (
    result.outcome === 'success' && result.status === (gameId === '2048' ? 'completed' : 'timeout')
  );
}
export class MiniGameManager {
  private state: ManagerState = 'created';
  private challenge: Challenge | null = null;
  private listeners = new Set<(result: ChallengeResult) => void>();
  private generation = 0;
  private used = new Set<string>();
  private stateListeners = new Set<() => void>();
  private revision = 0;
  private runtime: GameRuntime | null = null;
  private attachment: symbol | null = null;
  private checkpoint: GameProgress = { elapsedMs: 0, score: 0 };
  private result: Readonly<ChallengeResult> | null = null;
  getResult() {
    return this.result;
  }
  hasMountedGame() {
    return this.attachment !== null;
  }
  private get active() {
    return this.state === 'running' || this.state === 'paused';
  }
  getRevision = () => this.revision;
  subscribe = (listener: () => void) => {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  };
  private change(state: ManagerState) {
    this.state = state;
    this.revision++;
    for (const listener of [...this.stateListeners]) {
      try {
        listener();
      } catch (error) {
        console.error('Manager state listener failed', error);
      }
    }
  }
  getState() {
    return this.state;
  }
  getChallenge(): Challenge | null {
    return this.challenge ? { ...this.challenge, options: { ...this.challenge.options } } : null;
  }
  initializeFormal(config: Readonly<P1ChallengeConfig>) {
    this.initialize({
      challengeId: config.challengeId,
      courseId: config.courseId,
      courseSessionId: config.courseSessionId,
      gameId: config.gameId,
      options: {
        ...defaults,
        seed: config.randomSeed,
        target: config.target2048,
        duration: config.durationSeconds ?? defaults.duration,
      },
    });
  }
  initialize(input: Challenge) {
    if (!['created', 'finished'].includes(this.state))
      throw new Error('Another challenge is active');
    if (
      !input.challengeId ||
      !input.courseId ||
      !input.courseSessionId ||
      this.used.has(input.challengeId)
    )
      throw new Error('Invalid or reused challenge identity');
    if (input.gameId === '2048') {
      validateConfig(config2048(input.options));
      seed2048(input.options.seed);
    } else if (input.gameId === 'runner') {
      validateRunnerConfig(configRunner(input.options));
      seedRunner(input.options.seed);
    } else if (input.gameId === 'snake' || input.gameId === 'word-whack') {
      seed2048(input.options.seed);
    } else throw new Error('Unsupported game');
    this.challenge = { ...input, options: { ...input.options } };
    this.used.add(input.challengeId);
    this.runtime = null;
    this.attachment = null;
    this.result = null;
    this.checkpoint = { elapsedMs: 0, score: 0 };
    this.generation++;
    this.change('ready');
  }
  start() {
    if (this.state !== 'ready') throw new Error('Challenge is not ready');
    this.change('running');
  }
  pause() {
    if (this.state !== 'running') throw new Error('Challenge is not running');
    this.change('paused');
  }
  resume() {
    if (this.state !== 'paused') throw new Error('Challenge is not paused');
    this.change('running');
  }
  abort() {
    if (!this.active) throw new Error('Challenge is not active');
    this.interrupt(this.runtime && !this.attachment ? 'error' : 'aborted');
  }
  // The same GameRuntime survives React Strict Mode effect replay. A remount has a new runtime.
  registerRuntime = (challengeId: string, runtime: GameRuntime) => {
    if (!this.active || this.challenge?.challengeId !== challengeId) return () => {};
    if (this.runtime && this.runtime !== runtime) {
      this.interrupt('error');
      return () => {};
    }
    const attachment = Symbol();
    const generation = this.generation;
    this.runtime = runtime;
    this.attachment = attachment;
    return () => {
      if (generation !== this.generation || this.attachment !== attachment) return;
      this.checkpoint = runtime.readProgress();
      this.attachment = null;
      if (!this.active) {
        this.runtime = null;
        return;
      }
      queueMicrotask(() => {
        if (generation === this.generation && !this.attachment && this.active)
          this.interrupt('error');
      });
    };
  };
  private interrupt(status: 'aborted' | 'error') {
    const runtime = this.attachment ? this.runtime : null;
    const result: Result = {
      ...(runtime?.readProgress() ?? this.checkpoint),
      outcome: 'failure',
      status,
    };
    runtime?.stop(result);
    this.complete(result);
  }
  onFinished(listener: (result: ChallengeResult) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  createFinishHandler() {
    const generation = this.generation;
    return (result: Result) => {
      if (generation !== this.generation || !this.active || !this.challenge) return;
      if (!validResult(this.challenge.gameId, result)) {
        this.interrupt('error');
        return;
      }
      this.complete(result);
    };
  }
  private complete(result: Result) {
    if (!this.active || !this.challenge) return;
    const value: ChallengeResult = {
      ...result,
      ...(result.wordHits && { wordHits: Object.freeze([...result.wordHits]) }),
      elapsedMs: Math.round(result.elapsedMs),
      challengeId: this.challenge.challengeId,
      courseId: this.challenge.courseId,
      courseSessionId: this.challenge.courseSessionId,
      gameId: this.challenge.gameId,
    };
    const listeners = [...this.listeners];
    this.result = Object.freeze(value);
    if (!this.attachment) this.runtime = null;
    this.change('finished');
    for (const listener of listeners) {
      try {
        listener(value);
      } catch (error) {
        console.error('Manager result listener failed', error);
      }
    }
  }
  dispose() {
    if (this.state === 'disposed') return;
    this.generation++;
    this.runtime = null;
    this.attachment = null;
    this.challenge = null;
    this.result = null;
    this.listeners.clear();
    this.change('disposed');
    this.stateListeners.clear();
  }
}
export const defaultChallengeOptions = defaults;
