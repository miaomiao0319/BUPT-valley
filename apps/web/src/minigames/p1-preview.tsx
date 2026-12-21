import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { P1Game } from './P1Game';
import { categoryLabels, type WordCategory } from './wordWhack';

function Preview() {
  const [kind, setKind] = useState<'snake' | 'word-whack'>('snake');
  const [seed, setSeed] = useState(42);
  const [category, setCategory] = useState<WordCategory | ''>('');
  const [session, setSession] = useState<{
    id: number;
    kind: typeof kind;
    seed: number;
    category: typeof category;
  }>();
  return (
    <main className="p1-preview">
      <h1>课堂小游戏试玩</h1>
      <div className="p1-actions">
        <label>
          游戏{' '}
          <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
            <option value="snake">病毒清除贪吃蛇</option>
            <option value="word-whack">英语单词分类打地鼠</option>
          </select>
        </label>
        <label>
          随机种子{' '}
          <input
            type="number"
            min={0}
            max={4294967295}
            step={1}
            value={seed}
            onChange={(event) => setSeed(Number(event.target.value))}
          />
        </label>
        {kind === 'word-whack' && (
          <label>
            类别{' '}
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as typeof category)}
            >
              <option value="">随机</option>
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          disabled={!Number.isInteger(seed) || seed < 0 || seed > 4294967295}
          onClick={() => setSession({ id: (session?.id ?? 0) + 1, kind, seed, category })}
        >
          开始新一局
        </button>
      </div>
      {session && (
        <P1Game
          key={session.id}
          kind={session.kind}
          seed={session.seed}
          {...(session.category && { category: session.category })}
        />
      )}
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing preview root');
createRoot(root).render(<Preview />);
