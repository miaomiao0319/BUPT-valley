import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CampusUI, type CampusData } from './CampusUI';
import {
  GameMenu,
  GameStartScreen,
  SavePanel,
  ChallengeInvite,
  ChallengeResultView,
  InteractionHint,
  type SaveStatus,
  type StartupView,
  type ChallengeAcceptance,
  type OperationResolution,
} from './CampusOverlays';

// Development-only mock: no real business state or persistence.
const mock: CampusData = {
  semester: '第一学期',
  day: 1,
  weekday: '星期一',
  time: '08:00',
  location: '教学实验综合楼',
  energy: 80,
  hunger: 70,
  coins: 50,
  experience: 0,
  saveStatus: '预览数据（未保存）',
  nextCourse: '高等数学 09:00',
  courses: [
    {
      id: 'mock-1',
      day: 1,
      name: '高等数学',
      time: '09:00',
      place: '教学楼',
      attendance: '未签到',
    },
    { id: 'mock-2', day: 2, name: '体育', time: '10:00', place: '操场', attendance: '已签到' },
  ],
  progress: ['高等数学', '体育', '计算机基础', '英语'].map((name) => ({
    name,
    knowledge: 30,
    mastered: false,
  })),
};
const exampleSave = {
  id: 'mock-save',
  name: '校园生活',
  semester: '第一学期',
  day: 1,
  time: '08:00',
  updatedAt: '模拟时间',
  revision: 1,
};

const waitForMock = () => new Promise<void>((resolve) => window.setTimeout(resolve, 650));

function Preview() {
  const [data, setData] = useState(mock);
  const [notice, setNotice] = useState('');
  const [screen, setScreen] = useState<
    'none' | 'startup' | 'menu' | 'saves' | 'invite2048' | 'inviteRunner' | 'result'
  >('none');
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [outcome, setOutcome] = useState<'success' | 'failure'>('success');
  const [resultSaveStatus, setResultSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'save-failed' | 'verifying' | 'conflict'
  >('idle');
  const [active, setActive] = useState(false);
  const [checkpoint, setCheckpoint] = useState<ChallengeAcceptance>('started');
  const [dirty, setDirty] = useState(true);
  const [saves, setSaves] = useState([exampleSave]);
  const [startup, setStartup] = useState<StartupView>({ status: 'ready', latestSave: exampleSave });
  const [startupManage, setStartupManage] = useState(false);
  const [failStartup, setFailStartup] = useState(false);
  const [nextMockId, setNextMockId] = useState(1);
  const [verifyOutcome, setVerifyOutcome] = useState<'failed' | 'completed'>('failed');
  const [unknownStartup, setUnknownStartup] = useState(false);
  const [startupResolution, setStartupResolution] = useState<OperationResolution | null>(null);
  const [challengeResolution, setChallengeResolution] = useState<OperationResolution | null>(null);
  const [unknownSave, setUnknownSave] = useState(false);
  const [saveResolution, setSaveResolution] = useState<OperationResolution | null>(null);
  const [rewardResolution, setRewardResolution] = useState<OperationResolution | null>(null);
  const checkpointRequest = useRef('');

  function readyStartup(): StartupView {
    const latestSave = saves.at(-1);
    return latestSave ? { status: 'ready', latestSave } : { status: 'ready' };
  }

  function openStartup(view: StartupView) {
    setStartup(view);
    setScreen('startup');
  }

  async function queryStartup() {
    openStartup({ status: 'querying' });
    await waitForMock();
    setStartup(readyStartup());
  }

  async function startSession(requestId: string, saveId?: string): Promise<'completed' | 'failed'> {
    await waitForMock();
    if (unknownStartup) {
      setUnknownStartup(false);
      window.setTimeout(() => {
        setStartupResolution({ requestId, outcome: verifyOutcome });
        if (verifyOutcome === 'completed') {
          setScreen('none');
          setNotice('模拟：App 确认启动成功并进入游戏');
        }
      }, 1600);
      throw new Error('Mock: result unknown');
    }
    if (failStartup) {
      setFailStartup(false);
      setStartup({
        status: 'failed',
        errorCode: saveId ? 'INVALID_SAVE_DATA' : 'SAVE_ID_CONFLICT',
      });
      return 'failed';
    }
    if (saveId) {
      const save = saves.find((item) => item.id === saveId);
      if (!save) {
        setStartup({ status: 'failed', errorCode: 'SAVE_NOT_FOUND' });
        return 'failed';
      }
      setNotice('模拟：已读取 ' + save.name);
    } else {
      setSaves([
        ...saves,
        { ...exampleSave, id: 'mock-new-' + nextMockId, name: '新游戏 ' + nextMockId },
      ]);
      setNextMockId(nextMockId + 1);
      setNotice('模拟：已建立新档，保留已有存档');
    }
    setDirty(false);
    setStatus('saved');
    setScreen('none');
    return 'completed';
  }

  async function simulateSave(requestId?: string, reward = false) {
    if (requestId && unknownSave) {
      setUnknownSave(false);
      if (reward) {
        setStatus('saving');
        setResultSaveStatus('saving');
      }
      window.setTimeout(() => {
        const finalStatus = verifyOutcome === 'completed' ? 'saved' : 'save-failed';
        setStatus(finalStatus);
        if (finalStatus === 'saved') setDirty(false);
        const result = { requestId, outcome: verifyOutcome };
        if (reward) {
          setResultSaveStatus(finalStatus);
          setRewardResolution(result);
        } else setSaveResolution(result);
      }, 1600);
      throw new Error('Mock: save result unknown');
    }
    setStatus('saving');
    if (reward) setResultSaveStatus('saving');
    await waitForMock();
    setDirty(false);
    setStatus('saved');
    if (reward) setResultSaveStatus('saved');
  }

  // Result-specific mock state is separate from manual save operations.
  function showResult(
    nextOutcome: 'success' | 'failure',
    nextStatus: 'idle' | 'saving' | 'saved' | 'save-failed' | 'verifying' | 'conflict',
  ) {
    setOutcome(nextOutcome);
    setResultSaveStatus(nextStatus);
    setStatus(nextStatus);
    setDirty(nextStatus !== 'saved');
    setActive(false);
    setScreen('result');
  }

  return (
    <div style={{ position: 'relative', minHeight: '100vh', background: '#c9d9c6' }}>
      <div style={{ position: 'absolute', bottom: 20, left: 20, right: 20 }}>
        <p>开发预览 · Mock 数据</p>
        <button
          onClick={() =>
            setData({
              ...data,
              time: '10:00',
              energy: 65,
              day: 2,
              weekday: '星期二',
              location: '操场',
              nextCourse: '体育 10:00',
            })
          }
        >
          模拟数据更新
        </button>
        <div>
          <button onClick={() => setScreen('invite2048')}>模拟 2048 邀请</button>
          <button onClick={() => setScreen('inviteRunner')}>模拟跑酷邀请</button>
          <button onClick={() => setCheckpoint('checkpoint-failed')}>
            下次接受时模拟检查点失败
          </button>
          <button onClick={() => setCheckpoint('checkpoint-conflict')}>
            下次接受时模拟检查点冲突
          </button>
          <button onClick={() => setCheckpoint('checkpoint-unconfirmed')}>
            下次接受时模拟写入结果不明
          </button>
          <button onClick={() => showResult('success', 'saved')}>模拟挑战成功</button>
          <button onClick={() => showResult('failure', 'saved')}>模拟挑战失败</button>
          <button onClick={() => showResult('success', 'saving')}>模拟结算保存中</button>
          <button onClick={() => showResult('success', 'save-failed')}>模拟结算保存失败</button>
          <button onClick={() => showResult('success', 'conflict')}>模拟结算存档冲突</button>
          <button onClick={() => setScreen('result')}>重新查看上次结果</button>
          <button onClick={() => setActive(!active)}>
            {active ? '结束模拟挑战' : '模拟挑战中'}
          </button>
          <button
            onClick={() => {
              setScreen('saves');
              setStatus('conflict');
              setDirty(true);
            }}
          >
            模拟存档冲突
          </button>
          <button
            onClick={() => {
              setScreen('saves');
              setStatus('save-failed');
              setDirty(true);
            }}
          >
            模拟保存失败
          </button>
        </div>
        <div>
          <button onClick={() => void queryStartup()}>模拟启动查询存档</button>
          <button
            onClick={() => {
              setSaves([]);
              openStartup({ status: 'ready' });
            }}
          >
            模拟启动无存档
          </button>
          <button onClick={() => openStartup({ status: 'failed', errorCode: 'INTERNAL_ERROR' })}>
            模拟查询失败
          </button>
          <button onClick={() => openStartup({ status: 'failed', errorCode: 'INVALID_SAVE_DATA' })}>
            模拟存档损坏
          </button>
          <button
            onClick={() => openStartup({ status: 'failed', errorCode: 'UNSUPPORTED_SAVE_VERSION' })}
          >
            模拟存档不兼容
          </button>
          <label>
            <input
              type="checkbox"
              checked={failStartup}
              onChange={(event) => setFailStartup(event.target.checked)}
            />
            下次启动操作失败
          </label>
          <label>
            <input
              type="checkbox"
              checked={unknownStartup}
              onChange={(event) => setUnknownStartup(event.target.checked)}
            />
            下次启动结果不明，等待模拟核实
          </label>
          <label>
            核实结果
            <select
              value={verifyOutcome}
              onChange={(event) => setVerifyOutcome(event.target.value as 'failed' | 'completed')}
            >
              <option value="failed">确认未提交，可重试</option>
              <option value="completed">确认已完成</option>
            </select>
          </label>
        </div>
        <div>
          <button onClick={() => void simulateSave()}>模拟自动保存</button>
          <label>
            <input
              type="checkbox"
              checked={unknownSave}
              onChange={(event) => setUnknownSave(event.target.checked)}
            />
            下次手动保存或奖励重试结果不明
          </label>
          <button
            onClick={() => {
              setDirty(true);
              setStatus('verifying');
            }}
          >
            模拟核实保存结果
          </button>
        </div>
        <span>{notice}</span>
      </div>
      <CampusUI
        data={data}
        saveFeedback={{ status, dirty }}
        onPanelChange={(open) => setNotice(open ? '预览：课程面板打开' : '预览：课程面板关闭')}
        onAction={(action) =>
          action === 'menu' ? setScreen('menu') : setNotice('预览：任务尚未接入')
        }
      />
      <InteractionHint location={data.location} action="查看课程" keyLabel="模拟提示" />
      {screen === 'startup' && (
        <GameStartScreen
          view={startup}
          resolution={startupResolution}
          onNewGame={(requestId) => startSession(requestId)}
          onContinue={(saveId, requestId) => startSession(requestId, saveId)}
          onManageSaves={() => {
            setStartupManage(true);
            setStatus('idle');
            setScreen('saves');
          }}
          onRetryQuery={() => void queryStartup()}
        />
      )}
      {screen === 'menu' && (
        <GameMenu
          challengeActive={active}
          saveStatus={status}
          onClose={() => setScreen('none')}
          onResume={() => setScreen('none')}
          onSave={() => setScreen('saves')}
          onLoad={() => setScreen('saves')}
        />
      )}
      {screen === 'saves' && (
        <SavePanel
          view={{ status, dirty, challengeActive: active, saves }}
          resolution={saveResolution}
          {...(!startupManage && { onSave: simulateSave })}
          onLoad={async (save) => {
            setStatus('loading');
            await waitForMock();
            if (startupManage) {
              setStartupManage(false);
              setScreen('none');
            }
            setStatus('idle');
            setDirty(false);
            setNotice('模拟：已读取 ' + save.name);
          }}
          onDelete={(save) => setSaves(saves.filter((item) => item.id !== save.id))}
          onReload={async () => {
            setStatus('loading');
            await waitForMock();
            setStatus('idle');
            setDirty(false);
          }}
          onCancelConflict={() => {
            setScreen('menu');
            setNotice('模拟：已取消重读，暂停写入并保留当前进度');
          }}
          onClose={() => {
            if (startupManage) {
              setStartupManage(false);
              openStartup(readyStartup());
            } else setScreen('menu');
          }}
        />
      )}
      {(screen === 'invite2048' || screen === 'inviteRunner') && (
        <ChallengeInvite
          invitation={{
            courseName: screen === 'invite2048' ? '高等数学' : '体育',
            game:
              screen === 'invite2048'
                ? { kind: '2048', targetTile: 1024 }
                : { kind: 'runner', durationSeconds: 45 },
          }}
          resolution={challengeResolution}
          onAccept={async (requestId) => {
            checkpointRequest.current = requestId;
            await waitForMock();
            if (checkpoint !== 'started') {
              if (checkpoint === 'checkpoint-unconfirmed') {
                window.setTimeout(() => {
                  setChallengeResolution({ requestId, outcome: verifyOutcome });
                  if (verifyOutcome === 'completed') {
                    setActive(true);
                    setScreen('none');
                    setNotice('模拟：App 确认挑战已启动');
                  }
                }, 1600);
              }
              setCheckpoint('started');
              return checkpoint;
            }
            setActive(true);
            setScreen('none');
            setNotice('模拟：已接受挑战');
            return 'started';
          }}
          recovery={{
            dirty,
            onReload: async () => {
              await waitForMock();
              if (verifyOutcome === 'failed') {
                setChallengeResolution({ requestId: checkpointRequest.current, outcome: 'failed' });
                setNotice('模拟：App 确认检查点未提交，可重试');
              } else {
                setChallengeResolution({
                  requestId: checkpointRequest.current,
                  outcome: 'completed',
                });
                setActive(true);
                setScreen('none');
                setNotice('模拟：App 确认挑战已启动');
              }
            },
            onCancel: () => {
              setStatus('conflict');
              setScreen('none');
              setNotice('模拟：已取消重读，保留当前进度');
            },
          }}
          onDecline={() => {
            setScreen('none');
            setNotice('模拟：已放弃挑战');
          }}
        />
      )}
      {screen === 'result' && (
        <ChallengeResultView
          score={128}
          outcome={outcome}
          rewards={[
            { label: '课程知识', value: outcome === 'success' ? 20 : 0 },
            { label: '校园经验', value: outcome === 'success' ? 8 : 2 },
          ]}
          saveStatus={resultSaveStatus}
          resolution={rewardResolution}
          onRetrySave={(requestId) => simulateSave(requestId, true)}
          onClose={() => setScreen('none')}
        />
      )}
    </div>
  );
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing root');
createRoot(root).render(<Preview />);
