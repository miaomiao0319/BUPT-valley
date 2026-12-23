import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { SemesterResult } from '../gameplay/p0';
import { Dialog } from './CampusOverlays';

export type CommandResult = { ok: true; message: string } | { ok: false; message: string };
export type CommandRequest = { sessionId: string; requestId: string };
export type CommandState = CommandRequest & {
  phase: 'pending' | 'unknown' | 'resolved';
  result?: CommandResult;
};
export type CommandContext = { sessionId: string; state?: CommandState };
type Submit = (id: string, request?: CommandRequest) => Promise<CommandResult>;

function useCommand(submit: Submit, context?: CommandContext) {
  const scope = useId();
  const sequence = useRef(0);
  const generation = useRef(0);
  const lock = useRef(false);
  useLayoutEffect(() => {
    return () => {
      generation.current += 1;
      lock.current = false;
    };
  }, [context?.sessionId]);
  const [local, setLocal] = useState<CommandState & { action?: Action }>();
  const [history, setHistory] = useState<{ sessionId: string; ids: string[] }>({
    sessionId: '',
    ids: [],
  });
  const sessionId = context?.sessionId ?? '';
  const active = local?.sessionId === sessionId ? local : undefined;
  const external = context?.state?.sessionId === sessionId ? context.state : undefined;
  const completed = history.sessionId === sessionId ? history.ids : [];
  if (
    active?.phase === 'unknown' &&
    external?.phase === 'resolved' &&
    external.requestId === active.requestId
  ) {
    const action = active.action;
    if (external.result?.ok && action && !action.repeatable && !completed.includes(action.id)) {
      setHistory({ sessionId, ids: [...completed, action.id] });
    }
    setLocal({ ...active, ...external });
  }
  const current =
    external &&
    (!active ||
      external.phase !== 'resolved' ||
      (external.requestId === active.requestId && active.phase !== 'pending'))
      ? external
      : active;
  const busy = current?.phase === 'pending';
  const unknown = current?.phase === 'unknown';
  async function run(action: Action) {
    if (lock.current || busy || unknown || completed.includes(action.id)) return;
    lock.current = true;
    const startGeneration = generation.current;
    const request = { sessionId, requestId: `${scope}:${++sequence.current}` };
    setLocal({ ...request, action, phase: 'pending' });
    try {
      const result = await (context ? submit(action.id, request) : submit(action.id));
      if (generation.current !== startGeneration) return;
      if (result.ok && !action.repeatable) {
        setHistory({ sessionId, ids: [...completed, action.id] });
      }
      setLocal({ ...request, action, phase: 'resolved', result });
    } catch {
      if (generation.current === startGeneration)
        setLocal({ ...request, action, phase: 'unknown' });
    } finally {
      if (generation.current === startGeneration) lock.current = false;
    }
  }
  return {
    busy,
    unknown,
    completed,
    result: current?.result,
    run,
    identity: JSON.stringify([sessionId, current?.requestId, current?.phase]),
  };
}

export type Action = {
  id: string;
  label: string;
  reason?: string;
  confirm?: string;
  repeatable?: boolean;
  revision?: string;
};
type Commands = ReturnType<typeof useCommand>;
function ActionList({
  actions,
  commands,
  feedback = true,
}: {
  actions: readonly Action[];
  commands: Commands;
  feedback?: boolean;
}) {
  const [confirmation, setConfirmation] = useState<Action & { identity: string }>();
  const current = actions.find((action) => action.id === confirmation?.id);
  const locked = commands.busy || commands.unknown;
  if (
    confirmation &&
    (!current ||
      current.reason ||
      current.confirm !== confirmation.confirm ||
      current.label !== confirmation.label ||
      current.revision !== confirmation.revision ||
      confirmation.identity !== commands.identity ||
      commands.completed.includes(current.id) ||
      locked)
  ) {
    setConfirmation(undefined);
  }
  return (
    <>
      {actions.map((action) => (
        <div key={action.id}>
          <button
            disabled={locked || !!action.reason || commands.completed.includes(action.id)}
            onClick={() =>
              action.confirm
                ? setConfirmation({ ...action, identity: commands.identity })
                : void commands.run(action)
            }
          >
            {action.label}
          </button>
          {action.reason && <span> {action.reason}</span>}
        </div>
      ))}
      {confirmation && current && !current.reason && !locked && (
        <div role="group" aria-label="确认操作">
          <p>{confirmation.confirm}</p>
          <button
            onClick={() => {
              setConfirmation(undefined);
              void commands.run(current);
            }}
          >
            确认操作
          </button>
          <button onClick={() => setConfirmation(undefined)}>取消</button>
        </div>
      )}
      {feedback && commands.busy && <p role="status">处理中</p>}
      {feedback && commands.result && (
        <p role={commands.result.ok ? 'status' : 'alert'}>{commands.result.message}</p>
      )}
      {feedback && commands.unknown && <p role="alert">结果待核实，请等待应用确认当前状态。</p>}
    </>
  );
}

export type AttendanceStatus =
  'pending' | 'attended' | 'expired' | 'absent' | 'excused' | 'leave' | 'made-up';
const attendanceLabels: Record<AttendanceStatus, string> = {
  pending: '待签到',
  attended: '签到成功',
  expired: '已过期',
  absent: '缺勤',
  excused: '已请假',
  leave: '已请假',
  'made-up': '已补签',
};
export type AttendanceNotice = {
  id: string;
  course: string;
  deadline: string;
  status: AttendanceStatus;
  unavailableReason?: string;
  revision?: string;
};
export function AttendanceLine({ notice }: { notice: AttendanceNotice }) {
  return (
    <p>
      {notice.course} · {attendanceLabels[notice.status]} · 截止 {notice.deadline}
    </p>
  );
}
export function AttendancePanel({
  notices,
  cards,
  exchangeCondition,
  exchange,
  corrections,
  leave,
  onCommand,
  commandContext,
}: {
  notices: readonly AttendanceNotice[];
  cards: number;
  exchangeCondition: string;
  exchange?: Action;
  corrections: readonly Action[];
  leave: readonly Action[];
  onCommand: Submit;
  commandContext?: CommandContext;
}) {
  const commands = useCommand(onCommand, commandContext);
  return (
    <section aria-label="点名与补签">
      <h3>随机签到</h3>
      {notices.length === 0 && <p>暂无点名通知。</p>}
      {notices.map((notice) => (
        <AttendanceLine notice={notice} key={notice.id} />
      ))}
      <h3>补签卡 {cards} 张</h3>
      <p>{exchangeCondition}</p>
      <ActionList
        commands={commands}
        actions={[
          ...notices
            .filter((notice) => notice.status === 'pending')
            .map((notice) => ({
              id: notice.id,
              label: `签到 · ${notice.course}`,
              ...(notice.unavailableReason && { reason: notice.unavailableReason }),
              ...(notice.revision && { revision: notice.revision }),
            })),
          ...(exchange ? [exchange] : []),
          ...corrections,
          ...leave,
        ]}
      />
    </section>
  );
}

export function CampusEvent({
  title,
  description,
  options,
  onChoose,
  commandContext,
  onClose,
}: {
  title: string;
  description: string;
  options: readonly Action[];
  onChoose: Submit;
  commandContext?: CommandContext;
  onClose: () => void;
}) {
  const commands = useCommand(onChoose, commandContext);
  return (
    <Dialog title={title} onClose={commands.busy ? undefined : onClose}>
      <p>{description}</p>
      <ActionList actions={commands.completed.length ? [] : options} commands={commands} />
    </Dialog>
  );
}

export type BoardItem = {
  id: string;
  title: string;
  category: '活动' | '兼职' | '任务';
  description: string;
  status: 'available' | 'completed' | 'blocked';
  reason?: string;
  action?: Action;
};
export function CampusBoard({
  items,
  onCommand,
  commandContext,
  onClose,
}: {
  items: readonly BoardItem[];
  onCommand: Submit;
  commandContext?: CommandContext;
  onClose: () => void;
}) {
  const commands = useCommand(onCommand, commandContext);
  return (
    <Dialog title="校园公告板" onClose={commands.busy ? undefined : onClose}>
      {items.map((item) => (
        <article className="campus-card" key={item.id}>
          <h3>
            {item.title} · {item.category}
          </h3>
          <p>{item.description}</p>
          <p>
            {item.status === 'available'
              ? '可参加'
              : item.status === 'completed'
                ? '已完成'
                : '条件不足'}
            {item.reason && ` · ${item.reason}`}
          </p>
          {item.status === 'available' && item.action && (
            <ActionList actions={[item.action]} commands={commands} feedback={false} />
          )}
        </article>
      ))}
      <ActionList actions={[]} commands={commands} />
    </Dialog>
  );
}

export function CampusService({
  title,
  details,
  actions,
  onCommand,
  commandContext,
  onClose,
}: {
  title: string;
  details: ReactNode;
  actions: readonly Action[];
  onCommand: Submit;
  commandContext?: CommandContext;
  onClose: () => void;
}) {
  const commands = useCommand(onCommand, commandContext);
  return (
    <Dialog title={title} onClose={commands.busy ? undefined : onClose}>
      {details}
      <ActionList commands={commands} actions={actions} />
    </Dialog>
  );
}

export function SemesterPanel({
  result,
  onNext,
  commandContext,
  achievements,
  evaluation,
  courseGrades,
  nextUnavailable,
  onClose,
}: {
  result: Omit<SemesterResult, 'courses' | 'badges'> & {
    courses: readonly Readonly<SemesterResult['courses'][number]>[];
    badges: readonly string[];
  };
  onNext: Submit;
  commandContext?: CommandContext;
  achievements?: readonly { id: string; name: string; condition: string; unlocked: boolean }[];
  evaluation?: string;
  courseGrades?: Readonly<Record<string, string>>;
  nextUnavailable?: string;
  onClose: () => void;
}) {
  return (
    <CampusService
      title={`第 ${result.semesterNumber} 学期结算`}
      details={
        <>
          <p>
            完成任务 {result.tasksCompleted} · 到访地点 {result.visitedLocations} · 活动{' '}
            {result.activities} · 兼职 {result.jobs}
          </p>
          <ul>
            {result.courses.map((course) => (
              <li key={course.courseId}>
                {course.name} · 知识 {course.knowledge} · 出勤 {course.attended}/{course.total}（
                {course.total ? Math.round((course.attended / course.total) * 100) + '%' : '—'}）
                {courseGrades?.[course.courseId] && ` · 等级 ${courseGrades[course.courseId]}`}
              </li>
            ))}
          </ul>
          <p>奖章：{result.badges.join('、') || '无'}</p>
          {evaluation && <p>综合评价：{evaluation}</p>}
          {achievements && (
            <>
              <h3>历史成就</h3>
              <ul>
                {achievements.map((item) => (
                  <li key={item.id}>
                    {item.name} · {item.unlocked ? '已解锁' : '未解锁'} · {item.condition}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      }
      actions={[
        {
          id: result.semesterId,
          label: '开始下一学期',
          confirm: '确认开始下一学期？',
          ...(nextUnavailable && { reason: nextUnavailable }),
        },
      ]}
      {...(commandContext && { commandContext })}
      onCommand={onNext}
      onClose={onClose}
    />
  );
}
