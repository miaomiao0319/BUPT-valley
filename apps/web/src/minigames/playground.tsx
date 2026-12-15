import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Game, defaults, config2048, configRunner, type Options, type Result } from './Game';
import { seededRandom, validateConfig } from './game2048';
import { seededRandom as runnerRandom, validateRunnerConfig } from './runner';
import './playground.css';

function Playground() {
  const [options, setOptions] = useState(defaults);
  const [kind, setKind] = useState<'2048' | 'runner' | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const fields: [keyof Options, string][] = [
    ['seed', '随机种子'],
    ['target', '2048 目标'],
    ['initial', '初始数量'],
    ['count', '每次生成数量'],
    ['weight2', '数字 2 权重'],
    ['weight4', '数字 4 权重'],
    ['duration', '跑酷时长（秒）'],
    ['speed', '障碍速度'],
    ['minHeight', '最小障碍高度'],
    ['maxHeight', '最大障碍高度'],
    ['minGap', '最小障碍间距'],
    ['maxGap', '最大障碍间距'],
  ];
  function start(k: '2048' | 'runner') {
    try {
      if (k === '2048') {
        validateConfig(config2048(options));
        seededRandom(options.seed);
      } else {
        validateRunnerConfig(configRunner(options));
        runnerRandom(options.seed);
      }
      setError('');
      setResult(null);
      setKind(k);
    } catch (e) {
      setError(e instanceof Error ? e.message : '配置无效');
    }
  }
  return (
    <main>
      <h1>小游戏开发试玩</h1>
      <p>独立测试会话，不连接课堂奖励或存档。</p>
      {kind ? (
        <>
          <Game kind={kind} options={options} finish={setResult} />
          {result && (
            <>
              <pre>{JSON.stringify(result, null, 2)}</pre>
              <button onClick={() => setKind(null)}>返回选择</button>
            </>
          )}
        </>
      ) : (
        <>
          <div className="fields">
            {fields.map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  value={options[key]}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      [key]: e.target.value === '' ? NaN : Number(e.target.value),
                    })
                  }
                />
              </label>
            ))}
          </div>
          {error && <p role="alert">配置错误：{error}</p>}
          <button onClick={() => start('2048')}>开始 2048</button>
          <button onClick={() => start('runner')}>开始跑酷</button>
        </>
      )}
    </main>
  );
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing root');
createRoot(root).render(<Playground />);
