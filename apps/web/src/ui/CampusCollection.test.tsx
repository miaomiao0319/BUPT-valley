import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { CampusService, type CommandState } from './CampusFeatures';
import { CatPanel, OutfitPanel, campusEvents } from './CampusCollection';

afterEach(cleanup);
const common = { onClose: vi.fn(), commandContext: { sessionId: 'one' } };
const confirm = () => fireEvent.click(screen.getByText('确认操作'));

test('repeatable purchases unlock after completion but reject duplicate submissions while pending', async () => {
  let finish!: () => void;
  const submit = vi.fn(
    () =>
      new Promise<{ ok: true; message: string }>((resolve) => {
        finish = () => resolve({ ok: true, message: '购买成功' });
      }),
  );
  render(
    <CampusService
      {...common}
      title="食堂"
      details={null}
      actions={[{ id: 'food', label: '购买', repeatable: true, confirm: '确认购买？' }]}
      onCommand={submit}
    />,
  );
  fireEvent.click(screen.getByText('购买'));
  confirm();
  fireEvent.click(screen.getByText('购买'));
  expect(submit).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  fireEvent.click(screen.getByText('购买'));
  confirm();
  expect(submit).toHaveBeenCalledTimes(2);
  await act(async () => finish());
});

test('App-owned unknown request survives modal remount and ignores a resolution for another session', () => {
  const state: CommandState = { sessionId: 'one', requestId: 'req', phase: 'unknown' };
  const submit = vi.fn();
  const renderPanel = (current: CommandState) => (
    <CampusService
      {...common}
      commandContext={{ sessionId: 'one', state: current }}
      title="宿舍"
      details={null}
      actions={[{ id: 'rest', label: '休息' }]}
      onCommand={submit}
    />
  );
  const first = render(renderPanel(state));
  first.unmount();
  const reopened = render(renderPanel(state));
  fireEvent.click(screen.getByText('休息'));
  expect(submit).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toContain('待核实');
  reopened.rerender(
    renderPanel({ ...state, phase: 'resolved', result: { ok: false, message: '确认未提交' } }),
  );
  expect((screen.getByText('休息') as HTMLButtonElement).disabled).toBe(false);
});

test('cat permissions unlock at 30, 60 and 80 and a saved photo cannot award again', () => {
  const submit = vi.fn();
  const cat = {
    name: '杏仁',
    appearance: '橘白',
    affinity: 0,
    food: 0,
    feedRemaining: 0,
    following: false,
  };
  const view = render(<CatPanel {...common} cat={{ ...cat, affinity: 29 }} onCommand={submit} />);
  const enabled = (name: string) =>
    !(screen.getByRole('button', { name }) as HTMLButtonElement).disabled;
  expect(enabled('观察')).toBe(true);
  expect(enabled('投喂')).toBe(false);
  expect(enabled('抚摸')).toBe(false);
  for (const affinity of [30, 59, 60, 79, 80, 100]) {
    view.rerender(<CatPanel {...common} cat={{ ...cat, affinity }} onCommand={submit} />);
    expect(enabled('抚摸')).toBe(affinity >= 30);
    expect(enabled('跟随')).toBe(affinity >= 60);
    expect(enabled('合照')).toBe(affinity >= 80);
  }
  view.rerender(
    <CatPanel
      {...common}
      cat={{
        ...cat,
        affinity: 80,
        photo: { player: '玩家', time: '今天', place: '校园', badge: '纪念章' },
      }}
      onCommand={submit}
    />,
  );
  expect(screen.getByText(/纪念章/)).toBeTruthy();
  fireEvent.click(screen.getByText('合照'));
  expect(submit).not.toHaveBeenCalled();
});

test('outfit confirmation invalidates on price change or losing eligibility', () => {
  const submit = vi.fn();
  const item = {
    id: 'sports',
    name: '运动服',
    color: '#888',
    price: 10,
    condition: '条件',
    unlocked: true,
    owned: false,
    equipped: false,
  };
  const panel = (price: number, unlocked: boolean, wardrobe: boolean) => (
    <OutfitPanel
      {...common}
      items={[{ ...item, price, unlocked }]}
      balance={30}
      wardrobe={wardrobe}
      onCommand={submit}
    />
  );
  const view = render(panel(10, true, false));
  fireEvent.click(screen.getByText('购买运动服'));
  expect(screen.getByText('确认操作')).toBeTruthy();
  view.rerender(panel(20, true, false));
  expect(screen.queryByText('确认操作')).toBeNull();
  view.rerender(panel(20, false, false));
  fireEvent.click(screen.getByText('购买运动服'));
  expect(submit).not.toHaveBeenCalled();
  view.rerender(panel(20, false, true));
  expect(screen.queryByText('装备运动服')).toBeNull();
});

test('outfit shop allows previewing unowned and locked outfits before purchase', () => {
  const submit = vi.fn();
  const renderPreview = vi.fn((outfit: { id: string; name: string }) => (
    <div data-testid="try-on-preview">{`试穿:${outfit.name}`}</div>
  ));
  render(
    <OutfitPanel
      {...common}
      balance={50}
      wardrobe={false}
      onCommand={submit}
      renderPreview={renderPreview}
      items={[
        {
          id: 'default',
          name: '校园常服',
          color: '#f0e8d7',
          trimColor: '#684752',
          price: 0,
          condition: '初始自带',
          unlocked: true,
          owned: true,
          equipped: true,
        },
        {
          id: 'hoodie',
          name: '邮苑卫衣',
          color: '#4f78a8',
          trimColor: '#223a54',
          price: 30,
          condition: '在学生活动中心花费 30 邮币购买',
          unlocked: false,
          owned: false,
          equipped: false,
        },
      ]}
    />,
  );
  expect(screen.getByTestId('try-on-preview').textContent).toBe('试穿:校园常服');
  fireEvent.click(screen.getByRole('button', { name: /^邮苑卫衣/ }));
  expect(screen.getByTestId('try-on-preview').textContent).toBe('试穿:邮苑卫衣');
  expect(submit).not.toHaveBeenCalled();
});

test('the eight campus event templates have unique IDs and an ignore option', () => {
  expect(new Set(campusEvents.map((event) => event.id)).size).toBe(8);
  expect(
    campusEvents.every((event) => event.options.some((option) => option.id === 'ignore')),
  ).toBe(true);
});

test('an old request cannot release an unknown action in the current session', async () => {
  const submit = vi.fn().mockRejectedValueOnce(new Error('unknown'));
  const panel = (state?: CommandState) => (
    <CampusService
      {...common}
      commandContext={{ sessionId: 'one', ...(state && { state }) }}
      title="食堂"
      details={null}
      actions={[{ id: 'a', label: '购买', repeatable: true }]}
      onCommand={submit}
    />
  );
  const view = render(panel());
  await act(async () => fireEvent.click(screen.getByText('购买')));
  const request = submit.mock.calls[0]![1];
  const resolved = {
    phase: 'resolved' as const,
    result: { ok: false as const, message: '确认未提交' },
  };
  view.rerender(panel({ ...request, ...resolved, requestId: 'old' }));
  expect(screen.getByRole('alert').textContent).toContain('待核实');
  view.rerender(panel({ ...request, ...resolved, sessionId: 'old-session' }));
  expect(screen.getByRole('alert').textContent).toContain('待核实');
  view.rerender(panel({ ...request, ...resolved }));
  view.rerender(panel());
  expect((screen.getByText('购买') as HTMLButtonElement).disabled).toBe(false);
});

test('late success after a session change leaves new actions available', async () => {
  let finish!: (result: { ok: true; message: string }) => void;
  const submit = vi.fn(
    () =>
      new Promise<{ ok: true; message: string }>((resolve) => {
        finish = resolve;
      }),
  );
  const panel = (sessionId: string) => (
    <CampusService
      {...common}
      commandContext={{ sessionId }}
      title="宿舍"
      details={null}
      actions={[{ id: 'rest', label: '休息' }]}
      onCommand={submit}
    />
  );
  const view = render(panel('one'));
  fireEvent.click(screen.getByText('休息'));
  view.rerender(panel('two'));
  await act(async () => finish({ ok: true, message: '旧会话结果' }));
  expect(screen.queryByText('旧会话结果')).toBeNull();
  expect((screen.getByText('休息') as HTMLButtonElement).disabled).toBe(false);
});

test.each([false, true])(
  'verified completion remains correct after a later failure (repeatable=%s)',
  async (repeatable) => {
    const submit = vi
      .fn()
      .mockRejectedValueOnce(new Error('lost response'))
      .mockResolvedValueOnce({ ok: false, message: '其他操作失败' });
    const panel = (state?: CommandState) => (
      <CampusService
        {...common}
        commandContext={{ sessionId: 'one', ...(state && { state }) }}
        title="校园操作"
        details={null}
        actions={[
          { id: 'original', label: '原操作', repeatable },
          { id: 'other', label: '其他操作' },
        ]}
        onCommand={submit}
      />
    );
    const view = render(panel());
    await act(async () => fireEvent.click(screen.getByText('原操作')));
    const request = submit.mock.calls[0]![1];
    view.rerender(
      panel({ ...request, phase: 'resolved', result: { ok: true, message: '核实完成' } }),
    );
    expect(screen.getByText('核实完成')).toBeTruthy();
    view.rerender(panel());
    await act(async () => fireEvent.click(screen.getByText('其他操作')));
    expect(screen.getByText('其他操作失败')).toBeTruthy();
    expect((screen.getByText('原操作') as HTMLButtonElement).disabled).toBe(!repeatable);
    if (!repeatable) {
      fireEvent.click(screen.getByText('原操作'));
      expect(submit).toHaveBeenCalledTimes(2);
    }
  },
);
