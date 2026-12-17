import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CampusUI, type CampusData } from './CampusUI';
import {
  GameMenu,
  SavePanel,
  ChallengeInvite,
  ChallengeResultView,
  InteractionHint,
  type SaveStatus,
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
function Preview() {
  const [data, setData] = useState(mock);
  const [notice, setNotice] = useState('');
  const [screen, setScreen] = useState<
    'none' | 'menu' | 'saves' | 'invite2048' | 'inviteRunner' | 'result'
  >('none');
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [outcome, setOutcome] = useState<'success' | 'failure'>('success');
  const [resultSaveStatus, setResultSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'save-failed'
  >('idle');
  const [active, setActive] = useState(false);
  const [failCheckpoint, setFailCheckpoint] = useState(false);
  const [dirty, setDirty] = useState(true);
  const [saves, setSaves] = useState([
    {
      id: 'mock-save',
      name: '校园生活',
      semester: '第一学期',
      day: 1,
      time: '08:00',
      updatedAt: '模拟时间',
      revision: 1,
    },
  ]);

  // Result-specific mock state is separate from manual save operations.
  function showResult(
    nextOutcome: 'success' | 'failure',
    nextStatus: 'idle' | 'saving' | 'saved' | 'save-failed',
  ) {
    setOutcome(nextOutcome);
    setResultSaveStatus(nextStatus);
    setActive(false);
    setScreen('result');
  }

  return (
    <div style={{ position: 'relative', minHeight: '100vh', background: '#c9d9c6' }}>
      <div style={{ position: 'absolute', bottom: 20, left: 20 }}>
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
          <button onClick={() => setFailCheckpoint(true)}>下次接受时模拟检查点失败</button>
          <button onClick={() => showResult('success', 'saved')}>模拟挑战成功</button>
          <button onClick={() => showResult('failure', 'saved')}>模拟挑战失败</button>
          <button onClick={() => showResult('success', 'saving')}>模拟结算保存中</button>
          <button onClick={() => showResult('success', 'save-failed')}>模拟结算保存失败</button>
          <button onClick={() => setActive(!active)}>
            {active ? '结束模拟挑战' : '模拟挑战中'}
          </button>
          <button
            onClick={() => {
              setScreen('saves');
              setStatus('conflict');
            }}
          >
            模拟存档冲突
          </button>
          <button
            onClick={() => {
              setScreen('saves');
              setStatus('save-failed');
            }}
          >
            模拟保存失败
          </button>
        </div>
        <span>{notice}</span>
      </div>
      <CampusUI
        data={data}
        onPanelChange={(open) => setNotice(open ? '预览：课程面板打开' : '预览：课程面板关闭')}
        onAction={(action) =>
          action === 'menu' ? setScreen('menu') : setNotice('预览：任务尚未接入')
        }
      />
      <InteractionHint location={data.location} action="查看课程" keyLabel="模拟提示" />
      {screen === 'menu' && (
        <GameMenu
          challengeActive={active}
          onClose={() => setScreen('none')}
          onResume={() => setScreen('none')}
          onSave={() => setScreen('saves')}
          onLoad={() => setScreen('saves')}
        />
      )}
      {screen === 'saves' && (
        <SavePanel
          view={{ status, dirty, challengeActive: active, saves }}
          onSave={() => {
            setStatus('saved');
            setDirty(false);
          }}
          onLoad={() => {
            setStatus('idle');
            setDirty(false);
          }}
          onDelete={(save) => setSaves(saves.filter((item) => item.id !== save.id))}
          onReload={() => {
            setStatus('idle');
            setDirty(false);
          }}
          onCancelConflict={() => setStatus('idle')}
          onClose={() => setScreen('menu')}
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
          onAccept={() => {
            if (failCheckpoint) {
              setFailCheckpoint(false);
              return 'checkpoint-failed';
            }
            setActive(true);
            setScreen('none');
            setNotice('模拟：已接受挑战');
            return 'started';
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
          onRetrySave={() => setResultSaveStatus('saved')}
          onClose={() => setScreen('none')}
        />
      )}
    </div>
  );
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing root');
createRoot(root).render(<Preview />);
