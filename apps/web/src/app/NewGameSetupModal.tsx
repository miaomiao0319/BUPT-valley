import { useState } from 'react';
import { defaultTimetable, validateTimetable, type Timetable } from '../gameplay/p0';
import { OUTFIT_CATALOG } from '../gameplay/p1/p1Features';

const START_SLOTS = [
  { label: '08:00 - 09:30', startMinute: 480, endMinute: 570 },
  { label: '10:00 - 11:30', startMinute: 600, endMinute: 690 },
  { label: '14:00 - 15:30', startMinute: 840, endMinute: 930 },
  { label: '16:00 - 17:30', startMinute: 960, endMinute: 1050 },
];

const formatMin = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export interface NewGameSetupResult {
  nickname: string;
  outfitId: string;
  timetable: Timetable;
}

export function NewGameSetupModal({
  onConfirm,
  onCancel,
}: {
  onConfirm: (setup: NewGameSetupResult) => Promise<void> | void;
  onCancel: () => void;
}) {
  const [nickname, setNickname] = useState('北邮er');
  const [outfitId, setOutfitId] = useState('uniform');
  const [timetable, setTimetable] = useState<Timetable>(() => defaultTimetable());
  const [addDay, setAddDay] = useState(1);
  const [addCourse, setAddCourse] = useState<'math' | 'pe'>('math');
  const [addSlotIndex, setAddSlotIndex] = useState(2);
  const [submitting, setSubmitting] = useState(false);

  const trimmedName = nickname.trim();
  const tableCheck = validateTimetable(timetable);
  const canStart = trimmedName.length > 0 && tableCheck.ok && !submitting;

  function addSession() {
    const slot = START_SLOTS[addSlotIndex]!;
    const nextId = `custom-${addCourse}-d${addDay}-${slot.startMinute}-${Date.now()}`;
    setTimetable((prev) => ({
      ...prev,
      sessions: [
        ...prev.sessions,
        {
          sessionId: nextId,
          courseId: addCourse,
          day: addDay,
          startMinute: slot.startMinute,
          endMinute: slot.endMinute,
          locationId: addCourse === 'math' ? 'teaching' : 'activity',
          kind: 'regular',
        },
      ],
    }));
  }

  function removeSession(sessionId: string) {
    setTimetable((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.sessionId !== sessionId),
    }));
  }

  async function handleSubmit() {
    if (!canStart) return;
    setSubmitting(true);
    try {
      await onConfirm({
        nickname: trimmedName,
        outfitId,
        timetable,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="account-cloud-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="创建角色与课表"
    >
      <div className="account-cloud-modal">
        <header className="account-cloud-modal-header">
          <div>
            <h2>创建角色与自定义课表</h2>
            <p>配置你的北邮新生档案与本学期 7 天课表（实时校验时间冲突）</p>
          </div>
          <div className="account-cloud-modal-actions">
            <button type="button" className="account-cloud-btn" onClick={onCancel}>
              取消
            </button>
          </div>
        </header>

        <div className="account-cloud-modal-body">
          <section className="account-cloud-card" aria-label="角色设置">
            <h3>角色档案</h3>
            <label>
              角色昵称
              <input
                type="text"
                value={nickname}
                maxLength={16}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="输入角色昵称"
              />
            </label>
            {trimmedName.length === 0 && <p role="alert">昵称不能为空。</p>}

            <div className="setup-outfit-picker">
              <span>初始服装外观：</span>
              {OUTFIT_CATALOG.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={outfitId === item.id ? 'setup-chip active' : 'setup-chip'}
                  onClick={() => setOutfitId(item.id)}
                >
                  <i className="setup-swatch" style={{ backgroundColor: item.color }} />
                  {item.name}
                </button>
              ))}
            </div>
          </section>

          <section className="account-cloud-card" aria-label="课表编辑">
            <div className="setup-section-head">
              <h3>本学期课表（共 {timetable.sessions.length} 节）</h3>
              <button type="button" onClick={() => setTimetable(defaultTimetable())}>
                恢复预设课表
              </button>
            </div>

            {!tableCheck.ok && (
              <p role="alert" className="account-cloud-banner">
                课表校验未通过（{tableCheck.error.code}
                ）：请检查是否存在同一天时间重叠，或确保每门课程至少安排 1 节。
              </p>
            )}

            <div className="setup-add-row">
              <label>
                星期
                <select value={addDay} onChange={(e) => setAddDay(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      第 {d} 天
                    </option>
                  ))}
                </select>
              </label>
              <label>
                课程
                <select
                  value={addCourse}
                  onChange={(e) => setAddCourse(e.target.value as 'math' | 'pe')}
                >
                  <option value="math">高等数学（教学楼）</option>
                  <option value="pe">大学体育（活动中心）</option>
                </select>
              </label>
              <label>
                时段
                <select
                  value={addSlotIndex}
                  onChange={(e) => setAddSlotIndex(Number(e.target.value))}
                >
                  {START_SLOTS.map((slot, idx) => (
                    <option key={slot.label} value={idx}>
                      {slot.label}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={addSession}>
                添加课程
              </button>
            </div>

            <ul className="setup-session-list">
              {timetable.sessions
                .slice()
                .sort((a, b) => a.day - b.day || a.startMinute - b.startMinute)
                .map((s) => (
                  <li key={s.sessionId}>
                    <span>
                      第{s.day}天 · {formatMin(s.startMinute)}–{formatMin(s.endMinute)} ·{' '}
                      {s.courseId === 'math' ? '高等数学' : '大学体育'}（
                      {s.locationId === 'teaching' ? '教学实验综合楼' : '学生活动中心'}）
                    </span>
                    <button type="button" onClick={() => removeSession(s.sessionId)}>
                      移除
                    </button>
                  </li>
                ))}
            </ul>
          </section>

          <div className="setup-footer">
            <button
              type="button"
              className="account-cloud-btn"
              disabled={!canStart}
              onClick={() => void handleSubmit()}
            >
              {submitting ? '正在创建档案...' : '以此配置开始新游戏'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
