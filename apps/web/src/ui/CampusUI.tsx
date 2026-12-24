import { useState, type ReactNode } from 'react';
import { SaveIndicator, type SaveView } from './CampusOverlays';
import { AttendanceLine, type AttendanceNotice } from './CampusFeatures';
import './campus.css';

// Internal presentation data, not a frozen team contract.
export interface CampusData {
  semester: string;
  day: number;
  weekday: string;
  time: string;
  location: string;
  energy: number;
  hunger: number;
  coins: number;
  experience: number;
  saveStatus: string;
  courses: readonly {
    id: string;
    day: number;
    name: string;
    time: string;
    place: string;
    attendance: string;
    category?: 'regular' | 'featured';
  }[];
  nextCourse: string;
  progress: readonly { name: string; knowledge: number; mastered: boolean }[];
}
export function Button({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  );
}
export function Card({ children }: { children: ReactNode }) {
  return <div className="campus-card">{children}</div>;
}
export function Progress({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <span>
        {label} {value}/100
      </span>
      <progress aria-label={label} max={100} value={value} />
    </div>
  );
}
export function CampusUI({
  data,
  saveFeedback,
  onPanelChange,
  onAction,
  features,
}: {
  data: CampusData;
  saveFeedback?: Pick<SaveView, 'status' | 'dirty' | 'lastSavedAt'>;
  onPanelChange: (open: boolean) => void;
  onAction: (action: 'tasks' | 'menu') => void;
  features?: {
    notices: readonly AttendanceNotice[];
    attendance: ReactNode;
    onBoard: () => void;
  };
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'schedule' | 'progress'>('schedule');
  function panel(value: boolean) {
    setOpen(value);
    onPanelChange(value);
  }
  return (
    <div className="campus-ui">
      <header
        className="campus-hud"
        onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
      >
        <Card>
          <span className="campus-eyebrow">邮苑物语 · 校园生活</span>
          <strong>
            {data.semester} · 第{data.day}天 · {data.weekday}
          </strong>
          <p>
            {data.time} · {data.location}
            {!saveFeedback && <> / 本地保存：{data.saveStatus}</>}
          </p>
          {saveFeedback && <SaveIndicator {...saveFeedback} />}
          {features?.notices
            .filter((notice) => notice.status === 'pending')
            .map((notice) => (
              <AttendanceLine key={notice.id} notice={notice} />
            ))}
          <p>
            体力 {data.energy} · 饱腹 {data.hunger} · 邮币 {data.coins} · 校园经验 {data.experience}
          </p>
          <p>
            今日课程：
            {data.courses
              .filter((c) => c.day === data.day)
              .map((c) => `${c.name}（${c.attendance}）`)
              .join('、') || '无'}{' '}
            / 下一节：{data.nextCourse}
          </p>
        </Card>
        <nav>
          <Button onClick={() => panel(!open)}>课程</Button>
          <Button onClick={() => onAction('tasks')}>任务</Button>
          <Button onClick={() => onAction('menu')}>菜单</Button>
          {features && <Button onClick={features.onBoard}>公告板</Button>}
        </nav>
      </header>
      {open && (
        <aside
          className="campus-panel"
          aria-label="课程面板"
          onKeyDown={(event) => event.stopPropagation()}
          onKeyUp={(event) => event.stopPropagation()}
        >
          <div className="campus-panel-head">
            <h2>课程</h2>
            <Button onClick={() => panel(false)}>关闭</Button>
          </div>
          <div role="tablist" aria-label="课程内容">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'schedule'}
              onClick={() => setTab('schedule')}
            >
              本学期课表
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'progress'}
              onClick={() => setTab('progress')}
            >
              学习进度
            </button>
          </div>
          {tab === 'schedule' ? (
            <div>
              {features?.attendance}
              {Array.from({ length: 7 }, (_, i) => i + 1).map((day) => (
                <Card key={day}>
                  <strong>
                    第{day}天{day === data.day ? '（今天）' : ''}
                  </strong>
                  {data.courses
                    .filter((c) => c.day === day)
                    .map((c) => (
                      <p key={c.id}>
                        {c.time} · {c.name}
                        {c.category &&
                          (c.category === 'featured' ? ' · 特色课' : ' · 普通课')} · {c.place} ·{' '}
                        {c.attendance}
                      </p>
                    ))}
                  {!data.courses.some((c) => c.day === day) && <p>无课程</p>}
                </Card>
              ))}
            </div>
          ) : (
            <div>
              {data.progress.map((p) => (
                <Card key={p.name}>
                  <Progress label={p.name} value={p.knowledge} />
                  <span>{p.mastered ? '已学满（不代表已获奖章）' : '学习中'}</span>
                </Card>
              ))}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
