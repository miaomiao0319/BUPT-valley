import { useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { MiniGameManager, defaultChallengeOptions } from './MiniGameManager';
import type { GameActivity } from './Game';
import { MiniGameHost } from './MiniGameHost';
import './playground.css';
function Preview() {
  const [manager, setManager] = useState(() => new MiniGameManager());
  const [counter, setCounter] = useState(0);
  const [activity, setActivity] = useState<GameActivity | null>(null);
  useSyncExternalStore(manager.subscribe, manager.getRevision);
  const state = manager.getState();
  const result = manager.getResult();
  function create(gameId: '2048' | 'runner') {
    const id = counter + 1;
    manager.initialize({
      challengeId: `preview-${id}`,
      courseId: 'mock-course',
      courseSessionId: `mock-${id}`,
      gameId,
      options: { ...defaultChallengeOptions, seed: id },
    });
    setCounter(id);
    setActivity(null);
  }
  return (
    <main>
      <h1>管理器联调预览</h1>
      <p>仅开发模拟，不连接业务。</p>
      <p>
        App 控制状态：{state} / 游戏实际状态：{result ? 'finished' : (activity ?? '未启动')} /
        会话：{manager.getChallenge()?.challengeId ?? '无'}
      </p>
      {(state === 'created' || state === 'finished') && (
        <>
          <button onClick={() => create('2048')}>初始化 2048</button>
          <button onClick={() => create('runner')}>初始化跑酷</button>
        </>
      )}
      {state === 'ready' && <button onClick={() => manager.start()}>正式启动</button>}
      {state === 'running' && (
        <button onMouseDown={(e) => e.preventDefault()} onClick={() => manager.pause()}>
          App 暂停
        </button>
      )}
      {state === 'paused' && (
        <button onMouseDown={(e) => e.preventDefault()} onClick={() => manager.resume()}>
          App 恢复
        </button>
      )}
      {state === 'running' && activity === 'paused' && (
        <p>游戏已暂停。取消退出确认或点击游戏内的“继续”恢复。</p>
      )}
      {(state === 'running' || state === 'paused') && (
        <button onClick={() => manager.abort()}>App 中止</button>
      )}
      <button
        onClick={() => {
          manager.dispose();
          setActivity(null);
          setManager(new MiniGameManager());
        }}
      >
        释放会话
      </button>
      <MiniGameHost manager={manager} onActivityChange={setActivity} />
      {result && <pre>{JSON.stringify(result, null, 2)}</pre>}
    </main>
  );
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing root');
createRoot(root).render(<Preview />);
