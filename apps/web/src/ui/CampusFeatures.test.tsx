import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  AttendancePanel,
  CampusBoard,
  CampusEvent,
  SemesterPanel,
  type CommandResult,
} from './CampusFeatures';

afterEach(cleanup);
const notice = { id: 'math', course: '高等数学', deadline: '09:10', status: 'pending' as const };
const attendance = {
  notices: [notice],
  cards: 0,
  exchangeCondition: '需要校园经验',
  corrections: [],
  leave: [],
};

test('check-in is serialized and a confirmed success cannot be repeated', async () => {
  let finish!: (result: CommandResult) => void;
  const command = vi.fn(
    () =>
      new Promise<CommandResult>((resolve) => {
        finish = resolve;
      }),
  );
  render(<AttendancePanel {...attendance} onCommand={command} />);
  expect(screen.getByText(/截止 09:10/)).toBeTruthy();
  const button = screen.getByRole('button', { name: '签到 · 高等数学' }) as HTMLButtonElement;
  fireEvent.click(button);
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  await act(async () => finish({ ok: true, message: '签到成功' }));
  fireEvent.click(button);
  expect(command).toHaveBeenCalledExactlyOnceWith('math');
});

test('expired check-in is unavailable and exchange requires confirmation', async () => {
  const command = vi.fn().mockResolvedValue({ ok: true, message: '兑换完成' });
  const props = {
    ...attendance,
    onCommand: command,
    notices: [{ ...notice, status: 'expired' as const }],
  };
  const view = render(
    <AttendancePanel
      {...props}
      exchange={{ id: 'exchange', label: '兑换', reason: '条件不足', confirm: '确认兑换？' }}
    />,
  );
  expect(screen.queryByRole('button', { name: /签到/ })).toBeNull();
  expect(screen.getByText('条件不足')).toBeTruthy();
  fireEvent.click(screen.getByText('兑换'));
  expect(command).not.toHaveBeenCalled();
  view.rerender(
    <AttendancePanel
      {...props}
      exchange={{ id: 'exchange', label: '兑换', confirm: '确认兑换？' }}
    />,
  );
  fireEvent.click(screen.getByText('兑换'));
  expect(command).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByText('确认操作')));
  expect(command).toHaveBeenCalledExactlyOnceWith('exchange');
});

test('event option permits a definite failure retry and blocks after unknown outcome', async () => {
  const choose = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, message: '明确失败' })
    .mockRejectedValueOnce(new Error('lost response'));
  render(
    <CampusEvent
      title="校园事件"
      description="遇到同学"
      options={[
        { id: 'help', label: '帮助' },
        { id: 'leave', label: '离开' },
      ]}
      onChoose={choose}
      onClose={vi.fn()}
    />,
  );
  await act(async () => fireEvent.click(screen.getByText('帮助')));
  expect(screen.getByRole('alert').textContent).toContain('明确失败');
  await act(async () => fireEvent.click(screen.getByText('帮助')));
  expect(screen.getByRole('alert').textContent).toContain('待核实');
  fireEvent.click(screen.getByText('离开'));
  expect(choose).toHaveBeenCalledTimes(2);
});

test('board shows unavailable and completed items without offering commands', () => {
  const onCommand = vi.fn();
  render(
    <CampusBoard
      onCommand={onCommand}
      onClose={vi.fn()}
      items={[
        {
          id: 'a',
          title: '导览',
          category: '活动',
          description: '广场出发',
          status: 'completed',
          action: { id: 'a', label: '参加导览' },
        },
        {
          id: 'b',
          title: '整理',
          category: '兼职',
          description: '活动中心',
          status: 'blocked',
          reason: '体力不足',
          action: { id: 'b', label: '报名兼职' },
        },
      ]}
    />,
  );
  expect(screen.getByText('已完成')).toBeTruthy();
  expect(screen.getByText(/条件不足.*体力不足/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: '报名兼职' })).toBeNull();
  expect(screen.queryByRole('button', { name: '参加导览' })).toBeNull();
});

test('semester result uses the supplied statistics and confirms starting the next term', async () => {
  const next = vi.fn().mockResolvedValue({ ok: true, message: '已开始' });
  render(
    <SemesterPanel
      result={{
        semesterId: 'term-1',
        semesterNumber: 1,
        courses: [],
        badges: ['奖章'],
        activities: 2,
        jobs: 0,
        tasksCompleted: 1,
        visitedLocations: 4,
      }}
      onNext={next}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByText(/到访地点 4/)).toBeTruthy();
  fireEvent.click(screen.getByText('开始下一学期'));
  expect(next).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByText('确认操作')));
  expect(next).toHaveBeenCalledExactlyOnceWith('term-1');
});
