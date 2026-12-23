import { useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { MiniGameHost } from './MiniGameHost';
import { MiniGameManager, defaultChallengeOptions, type Challenge } from './MiniGameManager';
import './p1-preview.css';

const names = {
  '2048': '2048',
  runner: '火柴人跑酷',
  snake: '病毒清除贪吃蛇',
  'word-whack': '英语打地鼠',
} as const;

function Preview() {
  const [manager] = useState(() => new MiniGameManager());
  const [kind, setKind] = useState<Challenge['gameId']>('2048');
  const [seed, setSeed] = useState(42);
  useSyncExternalStore(manager.subscribe, manager.getRevision);
  const status = manager.getState();
  const result = manager.getResult();
  const canStart = status === 'created' || status === 'finished';
  return (
    <main className="p1-preview">
      <h1>四款课堂小游戏练习</h1>
      <div className="p1-actions">
        <label>
          游戏{' '}
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as Challenge['gameId'])}
          >
            {Object.entries(names).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          种子{' '}
          <input
            type="number"
            min={0}
            max={4294967295}
            value={seed}
            onChange={(event) => setSeed(Number(event.target.value))}
          />
        </label>
        <button
          disabled={!canStart || !Number.isInteger(seed) || seed < 0 || seed > 4294967295}
          onClick={() => {
            const id = crypto.randomUUID();
            manager.initialize({
              challengeId: id,
              courseId: 'practice',
              courseSessionId: id,
              gameId: kind,
              options: { ...defaultChallengeOptions, seed },
            });
            manager.start();
          }}
        >
          开启练习
        </button>
        {status === 'running' && <button onClick={() => manager.pause()}>外部暂停</button>}
        {status === 'paused' && <button onClick={() => manager.resume()}>解除外部暂停</button>}
        {(status === 'running' || status === 'paused') && (
          <button onClick={() => manager.abort()}>终止练习</button>
        )}
      </div>
      <MiniGameHost manager={manager} />
      {result && (
        <details>
          <summary>原始练习结果</summary>
          <pre>{JSON.stringify(result, null, 2)}</pre>
        </details>
      )}
    </main>
  );
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing preview root');
createRoot(root).render(<Preview />);
