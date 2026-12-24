import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { CampusUI, type CampusData } from './CampusUI';
import type { SaveStatus } from './CampusOverlays';

afterEach(cleanup);
const data: CampusData = {
  semester: '第一学期',
  day: 1,
  weekday: '星期一',
  time: '08:00',
  location: '教学实验综合楼',
  energy: 80,
  hunger: 70,
  coins: 50,
  experience: 0,
  saveStatus: '已保存',
  nextCourse: '数学',
  courses: [
    { id: '1', day: 1, name: '数学', time: '09:00', place: '教学楼', attendance: '未签到' },
  ],
  progress: [{ name: '体育', knowledge: 100, mastered: true }],
};
test('HUD reads props, updates and sends external actions without mutation', () => {
  const action = vi.fn();
  const panel = vi.fn();
  const before = structuredClone(data);
  const view = render(<CampusUI data={data} onAction={action} onPanelChange={panel} />);
  expect(screen.getByText(/08:00/)).toBeTruthy();
  fireEvent.click(screen.getByText('任务'));
  expect(action).toHaveBeenCalledWith('tasks');
  view.rerender(
    <CampusUI data={{ ...data, time: '10:00' }} onAction={action} onPanelChange={panel} />,
  );
  expect(screen.getByText(/10:00/)).toBeTruthy();
  expect(data).toStrictEqual(before);
});

test('HUD updates unobtrusive save feedback independently from the dirty flag', () => {
  const props = { data, onAction: vi.fn(), onPanelChange: vi.fn() };
  const view = render(<CampusUI {...props} saveFeedback={{ status: 'idle', dirty: false }} />);
  expect(screen.queryByRole('status')).toBeNull();
  const feedback: [SaveStatus, boolean, string][] = [
    ['idle', true, '有未保存进度'],
    ['saving', true, '保存中 · 有未保存进度'],
    ['saved', false, '已保存'],
    ['save-failed', true, '保存失败 · 有未保存进度'],
    ['conflict', true, '存档版本冲突 · 有未保存进度'],
    ['verifying', true, '正在核实保存结果 · 有未保存进度'],
  ];
  for (const [status, dirty, label] of feedback) {
    view.rerender(<CampusUI {...props} saveFeedback={{ status, dirty }} />);
    expect(screen.getByRole('status').textContent).toBe(label);
  }
  expect(props.onAction).not.toHaveBeenCalled();
});
test('course panel opens, shows attendance and progress and closes', () => {
  const panel = vi.fn();
  render(<CampusUI data={data} onAction={vi.fn()} onPanelChange={panel} />);
  fireEvent.click(screen.getByText('课程'));
  expect(panel).toHaveBeenCalledWith(true);
  expect(screen.getByText(/09:00.*未签到/)).toBeTruthy();
  fireEvent.click(screen.getByText('学习进度'));
  expect(screen.getByText('已学满（不代表已获奖章）')).toBeTruthy();
  expect(screen.getByLabelText('体育').getAttribute('value')).toBe('100');
  fireEvent.click(screen.getByText('关闭'));
  expect(panel).toHaveBeenLastCalledWith(false);
  expect(screen.queryByLabelText('课程面板')).toBeNull();
});

test('clicking 课程 again collapses the open course panel', () => {
  const panel = vi.fn();
  render(<CampusUI data={data} onAction={vi.fn()} onPanelChange={panel} />);
  const toggleButton = screen.getByRole('button', { name: '课程' });
  fireEvent.click(toggleButton);
  expect(screen.getByLabelText('课程面板')).toBeTruthy();
  expect(panel).toHaveBeenLastCalledWith(true);
  fireEvent.click(toggleButton);
  expect(screen.queryByLabelText('课程面板')).toBeNull();
  expect(panel).toHaveBeenLastCalledWith(false);
});

test('HUD updates every resource and location from new props', () => {
  const view = render(<CampusUI data={data} onAction={vi.fn()} onPanelChange={vi.fn()} />);
  expect(screen.getByText(/教学实验综合楼/)).toBeTruthy();
  view.rerender(
    <CampusUI
      data={{
        ...data,
        day: 2,
        weekday: '星期二',
        time: '11:00',
        location: '操场',
        energy: 55,
        hunger: 44,
        coins: 99,
        experience: 17,
        saveStatus: '保存失败',
      }}
      onAction={vi.fn()}
      onPanelChange={vi.fn()}
    />,
  );
  expect(screen.getByText(/星期二/)).toBeTruthy();
  expect(screen.getByText(/11:00.*操场.*保存失败/)).toBeTruthy();
  expect(screen.getByText(/体力 55.*饱腹 44.*邮币 99.*校园经验 17/)).toBeTruthy();
});

test('schedule shows seven days, attendance, course data and both tabs remain usable', () => {
  const courses = [
    ...data.courses,
    { id: '2', day: 2, name: '英语', time: '14:00', place: '教室', attendance: '已签到' },
  ];
  const panel = vi.fn();
  render(<CampusUI data={{ ...data, courses }} onAction={vi.fn()} onPanelChange={panel} />);
  fireEvent.click(screen.getByText('课程'));
  expect(screen.getByText('第1天（今天）')).toBeTruthy();
  expect(screen.getByText('第7天')).toBeTruthy();
  expect(screen.getByText(/14:00.*英语.*教室.*已签到/)).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: '学习进度' }));
  expect(screen.getByLabelText('体育').getAttribute('value')).toBe('100');
  fireEvent.click(screen.getByRole('tab', { name: '本学期课表' }));
  expect(screen.getByText(/09:00.*教学楼.*未签到/)).toBeTruthy();
  fireEvent.click(screen.getByText('关闭'));
  expect(panel.mock.calls).toEqual([[true], [false]]);
});

test('schedule and progress show all eight courses and accept App course categories', () => {
  const names = ['高等数学', '体育', '英语', '计算机基础', '物理', '思想政治', '大学语文', '艺术'];
  const courses: CampusData['courses'] = names.flatMap((name, index) =>
    [0, 1].map((session) => ({
      id: `${index}-${session}`,
      day: ((index + session) % 7) + 1,
      name,
      time: session === 0 ? '09:00' : '14:00',
      place: '教学楼',
      attendance: '未签到',
      category: index < 4 ? 'featured' : 'regular',
    })),
  );
  const progress = names.map((name, index) => ({ name, knowledge: 10 * index, mastered: false }));
  render(
    <CampusUI data={{ ...data, courses, progress }} onAction={vi.fn()} onPanelChange={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole('button', { name: '课程' }));
  expect(screen.getByText(/09:00.*高等数学.*特色课/)).toBeTruthy();
  expect(screen.getByText(/14:00.*艺术.*普通课/)).toBeTruthy();
  expect(screen.getAllByText(/特色课/)).toHaveLength(8);
  expect(screen.getAllByText(/普通课/)).toHaveLength(8);
  fireEvent.click(screen.getByRole('tab', { name: '学习进度' }));
  for (const [index, name] of names.entries()) {
    expect(screen.getByRole('progressbar', { name }).getAttribute('value')).toBe(
      String(index * 10),
    );
  }
});

test('HUD and panel stop keyboard events reaching world while emitting actions', () => {
  const world = vi.fn();
  window.addEventListener('keydown', world);
  const action = vi.fn();
  const view = render(<CampusUI data={data} onAction={action} onPanelChange={vi.fn()} />);
  const task = screen.getByRole('button', { name: '任务' });
  fireEvent.keyDown(task, { key: 'ArrowDown' });
  expect(world).not.toHaveBeenCalled();
  fireEvent.click(task);
  fireEvent.click(screen.getByRole('button', { name: '菜单' }));
  expect(action.mock.calls).toEqual([['tasks'], ['menu']]);
  fireEvent.click(screen.getByText('课程'));
  fireEvent.keyDown(screen.getByRole('tab', { name: '学习进度' }), { key: 'ArrowRight' });
  expect(world).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: 'w' });
  expect(world).toHaveBeenCalledOnce();
  expect(view.container.querySelector('.campus-ui')?.className).toBe('campus-ui');
  window.removeEventListener('keydown', world);
});
