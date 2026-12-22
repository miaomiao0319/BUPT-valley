import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CampusUI, type CampusData } from './CampusUI';
import {
  AttendancePanel,
  CampusBoard,
  CampusEvent,
  CampusService,
  SemesterPanel,
  type AttendanceNotice,
  type CommandRequest,
  type CommandState,
  type CommandResult,
} from './CampusFeatures';
import { campusEvents, CatPanel, OutfitPanel, type CatView, type Outfit } from './CampusCollection';

const sessionId = 'campus-mock';
const initial: CampusData = {
  semester: '第一学期',
  day: 1,
  weekday: '星期一',
  time: '08:52',
  location: '教学楼',
  energy: 70,
  hunger: 60,
  coins: 90,
  experience: 65,
  saveStatus: 'Mock',
  courses: [
    { id: 'math', day: 1, name: '高等数学', time: '09:00', place: '教学楼', attendance: '待签到' },
  ],
  nextCourse: '高等数学',
  progress: [{ name: '高等数学', knowledge: 0, mastered: false }],
};
// Preview fixtures only. B owns the real cost, time and reward rules.
const mockEffects: Record<
  string,
  { minutes?: number; experience?: number; energy?: number; hunger?: number; knowledge?: number }
> = {
  'lost-freshman': { minutes: 10, experience: 10 },
  'lost-card': { minutes: 15, experience: 15 },
  'library-help': { minutes: 15, experience: 10 },
  'green-campus': { energy: -5, experience: 10 },
  'course-question': { minutes: 15, knowledge: 5 },
  'meal-surprise': { hunger: 10 },
  'parcel-help': { minutes: 10, energy: -5, experience: 15 },
  'cat-encounter': { minutes: 5, experience: 5 },
};
const wardrobeSeed: Outfit[] = [
  ['uniform', '基础校服', '#496d9b', 0, '初始服装', true, true, true],
  ['sports', '运动服', '#c16a50', 25, '开放购买', true, false, false],
  ['casual', '校园休闲服', '#7b9b73', 85, '开放购买', true, false, false],
  ['cat', '猫咪主题服装', '#905aa0', 60, '取得猫咪合照奖章', false, false, false],
  ['academic', '学业成就服装', '#c19a4e', 100, '达到学业成就', false, false, false],
].map(([id, name, color, price, condition, unlocked, owned, equipped]) => ({
  id: String(id),
  name: String(name),
  color: String(color),
  price: Number(price),
  condition: String(condition),
  unlocked: Boolean(unlocked),
  owned: Boolean(owned),
  equipped: Boolean(equipped),
}));
const wait = () => new Promise<void>((resolve) => window.setTimeout(resolve, 400));
const fail = (message: string): CommandResult => ({ ok: false, message });
const ok = (message: string): CommandResult => ({ ok: true, message });
type Modal = 'board' | 'event' | 'meal' | 'dorm' | 'semester' | 'cat' | 'shop' | 'wardrobe';

function Preview() {
  const [data, setData] = useState(initial);
  const [modal, setModal] = useState<Modal>();
  const [courseOpen, setCourseOpen] = useState(false);
  const [scenario, setScenario] = useState('normal');
  const [status, setStatus] = useState<AttendanceNotice['status']>('pending');
  const [near, setNear] = useState(true);
  const [cards, setCards] = useState(0);
  const [exchanged, setExchanged] = useState(false);
  const [used, setUsed] = useState(false);
  const [eventIndex, setEventIndex] = useState(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const [cat, setCat] = useState<CatView>({
    name: '杏仁',
    appearance: '橘白短毛',
    affinity: 0,
    food: 3,
    feedRemaining: 3,
    following: false,
  });
  const [items, setItems] = useState(wardrobeSeed);
  const [state, setState] = useState<CommandState>();
  const requestLock = useRef<(CommandRequest & { actionId: string }) | null>(null);
  const template = campusEvents[eventIndex]!;
  const eventId = `day-1:${template.id}`;
  const close = () => setModal(undefined);
  const context = { sessionId, ...(state && { state }) };
  const notices: AttendanceNotice[] = [
    {
      id: 'check-math',
      course: '高等数学',
      deadline: '第 1 天 09:10',
      status,
      ...(!near && { unavailableReason: '请到教学楼签到' }),
    },
  ];

  async function execute(id: string, request?: CommandRequest): Promise<CommandResult> {
    if (!request || request.sessionId !== sessionId || requestLock.current)
      return fail('Mock：请先核实上一请求。');
    requestLock.current = { ...request, actionId: id };
    setState({ ...request, phase: 'pending' });
    await wait();
    if (scenario === 'unknown') {
      setState({ ...request, phase: 'unknown' });
      throw new Error('Mock: response lost');
    }
    const result = scenario === 'failed' ? fail('Mock：条件不满足。') : applyMockAction(id);
    finish(request, result);
    return result;
  }

  function applyMockAction(id: string): CommandResult {
    let result = ok('Mock：操作已完成。');
    const event = campusEvents.find((candidate) => id.startsWith(`day-1:${candidate.id}:`));
    const handledEvent = event && `day-1:${event.id}`;
    if (event) {
      if (completed.includes(handledEvent!)) return fail('Mock：该事件已处理。');
      if (id === `${handledEvent}:ignore`) result = ok('Mock：已忽略事件，未获得收益。');
      else {
        const effect = mockEffects[event.id]!;
        const [hours, minutes] = data.time.split(':').map(Number);
        const total = hours! * 60 + minutes! + (effect.minutes ?? 0);
        const time = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
        setData((previous) => ({
          ...previous,
          time,
          experience: previous.experience + (effect.experience ?? 0),
          energy: Math.max(0, previous.energy + (effect.energy ?? 0)),
          hunger: Math.min(100, previous.hunger + (effect.hunger ?? 0)),
          progress: previous.progress.map((course) =>
            effect.knowledge
              ? { ...course, knowledge: Math.min(100, course.knowledge + effect.knowledge) }
              : course,
          ),
        }));
        result = ok(`Mock 模拟效果（示例参数）：${event.options[0]!.effect}。`);
      }
    } else if (id === 'check-math') setStatus('attended');
    else if (id === 'exchange') {
      setData((previous) => ({ ...previous, experience: previous.experience - 60 }));
      setExchanged(true);
      setCards(1);
    } else if (id === 'make-up') {
      setUsed(true);
      setCards(0);
      setStatus('attended');
    } else if (id === 'meal')
      setData((previous) => ({
        ...previous,
        coins: previous.coins - 10,
        hunger: Math.min(100, previous.hunger + 35),
      }));
    else if (id === 'rest')
      setData((previous) => ({
        ...previous,
        energy: Math.min(100, previous.energy + 30),
        hunger: Math.max(0, previous.hunger - 5),
      }));
    else if (id === 'sleep')
      setData((previous) => ({ ...previous, day: previous.day + 1, energy: 100, time: '08:00' }));
    else if (id === 'feed')
      setCat((previous) => ({
        ...previous,
        food: previous.food - 1,
        feedRemaining: previous.feedRemaining - 1,
        affinity: Math.min(100, previous.affinity + 30),
      }));
    else if (id === 'pet')
      setCat((previous) => ({ ...previous, affinity: Math.min(100, previous.affinity + 5) }));
    else if (id === 'follow')
      setCat((previous) => ({ ...previous, following: !previous.following }));
    else if (id === 'photo') {
      setCat((previous) => ({
        ...previous,
        photo: {
          player: '校园旅人',
          time: `第${data.day}天 ${data.time}`,
          place: '教学楼前',
          badge: '校园猫伙伴（Mock）',
        },
      }));
      setItems((previous) =>
        previous.map((item) => (item.id === 'cat' ? { ...item, unlocked: true } : item)),
      );
    } else if (id.startsWith('buy:')) {
      const target = items.find((item) => item.id === id.slice(4));
      if (!target || target.owned || !target.unlocked || data.coins < target.price)
        result = fail('Mock：无法购买。');
      else {
        setData((previous) => ({ ...previous, coins: previous.coins - target.price }));
        setItems((previous) =>
          previous.map((item) => (item.id === target.id ? { ...item, owned: true } : item)),
        );
      }
    } else if (id.startsWith('equip:'))
      setItems((previous) =>
        previous.map((item) => ({ ...item, equipped: item.id === id.slice(6) })),
      );
    else if (id === 'term-1') {
      setData((previous) => ({ ...previous, day: 1, time: '08:00', semester: '第二学期' }));
      close();
    }
    if (result.ok) setCompleted((previous) => [...previous, handledEvent ?? id]);
    return result;
  }

  function finish(request: CommandRequest, result: CommandResult) {
    requestLock.current = null;
    setState({
      sessionId: request.sessionId,
      requestId: request.requestId,
      phase: 'resolved',
      result,
    });
  }

  function verify(committed: boolean) {
    const pending = requestLock.current;
    if (state?.phase !== 'unknown' || !pending || pending.requestId !== state.requestId) return;
    const result = committed
      ? applyMockAction(pending.actionId)
      : fail('Mock：已确认上一请求未提交，可以重新操作。');
    finish(pending, result.ok ? ok(`已核实提交。 ${result.message}`) : result);
  }
  const common = { commandContext: context, onCommand: execute, onClose: close };
  return (
    <main style={{ position: 'relative', minHeight: '100vh', background: '#d1e0d0' }}>
      <CampusUI
        data={data}
        features={{
          notices,
          onBoard: () => setModal('board'),
          attendance: (
            <AttendancePanel
              commandContext={context}
              notices={notices}
              cards={cards}
              exchangeCondition="每学期最多兑换及使用一次，兑换需 60 校园经验。仅补普通签到，无知识奖励。"
              exchange={{
                id: 'exchange',
                label: '兑换补签卡',
                confirm: '确认使用 60 校园经验兑换？',
                ...(exchanged
                  ? { reason: '本学期已兑换' }
                  : data.experience < 60
                    ? { reason: '校园经验不足' }
                    : {}),
              }}
              corrections={[
                {
                  id: 'make-up',
                  label: '使用补签卡',
                  confirm: '确认补普通签到？',
                  ...(used || cards === 0 || status !== 'absent'
                    ? { reason: '需要补签卡及可补签的普通缺勤课程' }
                    : {}),
                },
              ]}
              leave={[]}
              onCommand={execute}
            />
          ),
        }}
        onPanelChange={setCourseOpen}
        onAction={() => setModal('board')}
      />
      <section style={{ position: 'absolute', bottom: 20, left: 20, zIndex: 2 }}>
        <h1>校园特色功能 · Mock 预览</h1>
        <p>应用模式：{modal || courseOpen ? '面板打开' : '探索'}</p>
        <label>
          业务响应{' '}
          <select value={scenario} onChange={(event) => setScenario(event.target.value)}>
            <option value="normal">成功</option>
            <option value="failed">明确失败</option>
            <option value="unknown">结果不明</option>
          </select>
        </label>
        <button onClick={() => setNear(!near)}>切换签到地点</button>
        <button onClick={() => setStatus('expired')}>模拟过期</button>
        <button onClick={() => setStatus('absent')}>模拟缺勤</button>
        <button disabled={state?.phase !== 'unknown'} onClick={() => verify(true)}>
          模拟核实：已提交
        </button>
        <button disabled={state?.phase !== 'unknown'} onClick={() => verify(false)}>
          模拟核实：未提交
        </button>
        <label>
          事件{' '}
          <select
            value={eventIndex}
            onChange={(event) => setEventIndex(Number(event.target.value))}
          >
            {campusEvents.map((item, index) => (
              <option key={item.id} value={index}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        {(
          [
            ['event', '路遇事件'],
            ['meal', '食堂'],
            ['dorm', '宿舍'],
            ['cat', '猫咪与合照'],
            ['shop', '服装商店'],
            ['wardrobe', '衣柜'],
            ['semester', '学期结算'],
          ] as const
        ).map(([key, title]) => (
          <button key={key} onClick={() => setModal(key)}>
            {title}
          </button>
        ))}
      </section>
      {modal === 'board' && (
        <CampusBoard
          {...common}
          items={[
            {
              id: 'activity',
              title: '校园导览',
              category: '活动',
              description: '学生活动中心集合。',
              status: completed.includes('activity') ? 'completed' : 'available',
              action: { id: 'activity', label: '参加校园导览' },
            },
            {
              id: 'job',
              title: '整理资料',
              category: '兼职',
              description: '活动中心报名。',
              status:
                data.energy < 18
                  ? 'blocked'
                  : completed.includes('job')
                    ? 'completed'
                    : 'available',
              action: { id: 'job', label: '报名兼职' },
            },
            {
              id: 'task',
              title: '今日签到',
              category: '任务',
              description: '完成课程签到。',
              status: status === 'attended' ? 'completed' : 'available',
            },
          ]}
        />
      )}
      {modal === 'event' && (
        <CampusEvent
          key={eventId}
          {...common}
          title={template.title}
          description={`${template.place} · ${template.description}`}
          options={
            completed.includes(eventId)
              ? []
              : template.options.map((option) => ({
                  id: `${eventId}:${option.id}`,
                  label: option.effect ? `${option.label}（建议：${option.effect}）` : option.label,
                }))
          }
          onChoose={execute}
        />
      )}
      {modal === 'meal' && (
        <CampusService
          {...common}
          title="食堂"
          details={
            <p>
              饱腹 {data.hunger} · 邮币 {data.coins}
            </p>
          }
          actions={[
            {
              id: 'meal',
              label: '购买餐食',
              repeatable: true,
              confirm: '确认花费 10 邮币购买？',
              revision: `${data.coins}:${data.hunger}`,
              ...(data.coins < 10 || data.hunger === 100 ? { reason: '余额不足或饱腹已满' } : {}),
            },
          ]}
        />
      )}
      {modal === 'dorm' && (
        <CampusService
          {...common}
          title="宿舍"
          details={
            <p>
              体力 {data.energy} · 饱腹 {data.hunger} · 第{data.day}天 {data.time}
            </p>
          }
          actions={[
            {
              id: 'rest',
              label: '休息',
              repeatable: true,
              ...(data.energy === 100 && { reason: '体力已满' }),
            },
            {
              id: 'sleep',
              label: '睡觉',
              repeatable: true,
              confirm: '确认睡觉并推进时间？',
              revision: `${data.day}:${data.time}`,
            },
          ]}
        />
      )}
      {modal === 'cat' && <CatPanel {...common} cat={cat} />}
      {(modal === 'shop' || modal === 'wardrobe') && (
        <OutfitPanel
          key={modal}
          {...common}
          items={items}
          balance={data.coins}
          wardrobe={modal === 'wardrobe'}
        />
      )}
      {modal === 'semester' && (
        <SemesterPanel
          {...common}
          evaluation="完成本学期目标（Mock）"
          courseGrades={{ math: '良好（Mock）' }}
          {...(completed.includes('term-1') && { nextUnavailable: '已开始下一学期' })}
          result={{
            semesterId: 'term-1',
            semesterNumber: 1,
            courses: [{ courseId: 'math', name: '数学', knowledge: 80, attended: 5, total: 7 }],
            badges: ['示例奖章'],
            activities: 2,
            jobs: 1,
            tasksCompleted: 4,
            visitedLocations: 5,
          }}
          achievements={[
            { id: 'a', name: '校园探索者', condition: '完成探索挑战（示例）', unlocked: true },
            { id: 'b', name: '勤学奖章', condition: '达到指定课程进度（示例）', unlocked: false },
          ]}
          onNext={execute}
        />
      )}
    </main>
  );
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing preview root');
createRoot(root).render(<Preview />);
