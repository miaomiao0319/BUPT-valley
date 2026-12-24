import { useId, useState } from 'react';
import {
  TERM_RULES,
  termTimetable,
  validateTermTimetable,
  type CourseId,
  type V1Timetable,
} from '../gameplay/p0';
import { findOutfitStyle } from '../gameplay/p1/p1Features';
import {
  DEFAULT_PLAYER_AVATAR_ID,
  PLAYER_AVATARS,
  type PlayerAvatarId,
  type PlayerAvatarSpec,
  type PlayerGender,
} from '../world/PlayerAvatarCatalog';

const START_SLOTS = [
  { label: '09:00 - 10:30', startMinute: 540, endMinute: 630 },
  { label: '13:00 - 14:30', startMinute: 780, endMinute: 870 },
  { label: '16:00 - 17:30', startMinute: 960, endMinute: 1050 },
];

const COURSE_IDS = Object.keys(TERM_RULES.courses) as CourseId[];

const COURSE_META: Record<CourseId, { name: string; locationId: 'teaching' | 'activity' }> = {
  math: { name: TERM_RULES.courses.math[0], locationId: 'teaching' },
  pe: { name: TERM_RULES.courses.pe[0], locationId: 'activity' },
  english: { name: TERM_RULES.courses.english[0], locationId: 'teaching' },
  computer: { name: TERM_RULES.courses.computer[0], locationId: 'teaching' },
  physics: { name: TERM_RULES.courses.physics[0], locationId: 'teaching' },
  politics: { name: TERM_RULES.courses.politics[0], locationId: 'teaching' },
  chinese: { name: TERM_RULES.courses.chinese[0], locationId: 'teaching' },
  art: { name: TERM_RULES.courses.art[0], locationId: 'teaching' },
};

const formatMin = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export interface NewGameSetupResult {
  nickname: string;
  baseModelId: PlayerAvatarId;
  outfitId: string;
  timetable: V1Timetable;
}

export function AvatarPortrait({
  spec,
  outfitId = 'default',
  outfitColor,
  outfitTrimColor,
  className = 'setup-avatar-portrait',
}: {
  spec: PlayerAvatarSpec;
  outfitId?: string;
  outfitColor?: string;
  outfitTrimColor?: string;
  className?: string;
}) {
  const p = spec.palette;
  const gradientId = useId();
  const outfitStyle = findOutfitStyle(outfitId);
  const mainColor = outfitColor ?? outfitStyle.color;
  const trimColor = outfitTrimColor ?? outfitStyle.trimColor;
  return (
    <svg className={className} viewBox="0 0 88 96" role="img" aria-label={`${spec.name}形象预览`}>
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f8f4ec" />
          <stop offset="100%" stopColor="#e5efe4" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="84" height="92" rx="12" fill={`url(#${gradientId})`} />

      {/* Back hair layer */}
      {spec.hairStyle === 'high-ponytail' && (
        <>
          <path d="M55 24 C74 22 78 44 71 62 C65 55 62 42 54 34 Z" fill={p.hair} />
          <circle cx="58" cy="25" r="5" fill={p.accent} />
        </>
      )}
      {spec.hairStyle === 'long-straight' && (
        <path d="M21 32 C19 52 19 72 22 86 L66 86 C69 72 69 52 67 32 Z" fill={p.hair} />
      )}
      {spec.hairStyle === 'twin-buns' && (
        <>
          <circle cx="22" cy="24" r="9" fill={p.hair} />
          <circle cx="66" cy="24" r="9" fill={p.hair} />
          <rect x="15" y="27" width="12" height="3.5" rx="1.7" fill={p.accent} />
          <rect x="61" y="27" width="12" height="3.5" rx="1.7" fill={p.accent} />
          <rect x="22" y="34" width="44" height="24" rx="8" fill={p.hair} />
        </>
      )}
      {spec.hairStyle === 'wavy-wolf' && (
        <path d="M21 38 L18 60 L28 58 L60 58 L70 60 L67 38 Z" fill={p.hairShade} />
      )}

      {/* Shoulders & campus outfit */}
      <path d="M18 92 C19 72 29 66 44 66 C59 66 69 72 70 92 Z" fill={mainColor} />
      {outfitId === 'hoodie' ? (
        <>
          <path d="M29 67 C34 74 54 74 59 67 L55 75 C49 79 39 79 33 75 Z" fill={trimColor} />
          <line
            x1="39"
            y1="75"
            x2="38"
            y2="86"
            stroke="#f8faf5"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <line
            x1="49"
            y1="75"
            x2="50"
            y2="86"
            stroke="#f8faf5"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path d="M31 87 L57 87 L59 92 L29 92 Z" fill={trimColor} opacity="0.35" />
        </>
      ) : outfitId === 'scholar' ? (
        <>
          <path d="M35 66 L44 80 L53 66 Z" fill={p.innerShirt} />
          <path d="M32 67 L42 82 L37 83 L29 70 Z" fill={trimColor} />
          <path d="M56 67 L46 82 L51 83 L59 70 Z" fill={trimColor} />
          <circle cx="44" cy="84" r="1.6" fill={trimColor} />
          <circle cx="44" cy="89" r="1.6" fill={trimColor} />
          <rect x="51" y="78" width="6" height="4" rx="1" fill={trimColor} />
        </>
      ) : outfitId === 'friend' ? (
        <>
          <path
            d="M30 66 C34 73 54 73 58 66 C58 72 52 76 44 76 C36 76 30 72 30 66 Z"
            fill="#fff7e6"
          />
          <rect x="42.8" y="74" width="2.4" height="18" fill={trimColor} opacity="0.85" />
          <circle cx="54" cy="82" r="2.4" fill={trimColor} />
          <circle cx="51.8" cy="79" r="1.1" fill={trimColor} />
          <circle cx="54" cy="78.2" r="1.1" fill={trimColor} />
          <circle cx="56.2" cy="79" r="1.1" fill={trimColor} />
        </>
      ) : outfitId === 'volunteer' ? (
        <>
          <path d="M18 92 C19 72 29 66 44 66 C59 66 69 72 70 92 Z" fill={p.innerShirt} />
          <path d="M28 68 L39 68 L41 92 L26 92 Z" fill={mainColor} />
          <path d="M60 68 L49 68 L47 92 L62 92 Z" fill={mainColor} />
          <path d="M39 68 L44 78 L49 68" fill="none" stroke={trimColor} strokeWidth="2" />
          <rect x="50" y="79" width="7" height="5" rx="1.2" fill={trimColor} opacity="0.85" />
        </>
      ) : (
        <>
          <path d="M35 66 L44 76 L53 66 Z" fill={p.innerShirt} />
          <rect x="42.5" y="75" width="3" height="17" fill={trimColor} opacity="0.7" />
        </>
      )}

      {/* Neck & accessories on collar */}
      <rect x="39" y="57" width="10" height="11" rx="4" fill={p.skin} />
      {spec.accessory === 'ribbon-tie' && (
        <>
          <polygon points="36,71 44,75 36,79" fill={p.accent} />
          <polygon points="52,71 44,75 52,79" fill={p.accent} />
          <circle cx="44" cy="75" r="2.6" fill={p.accent} />
        </>
      )}
      {spec.accessory === 'gold-glasses-scarf' && (
        <>
          <rect x="31" y="64" width="26" height="8" rx="4" fill="#d8c4ae" />
          <rect x="49" y="70" width="7" height="15" rx="3" fill="#d8c4ae" />
        </>
      )}
      {spec.accessory === 'silver-glasses-collar' && (
        <polygon points="42,72 46,72 45.5,89 42.5,89" fill={p.bottom} />
      )}

      {/* Head */}
      <rect x="25" y="23" width="38" height="38" rx="16" fill={p.skin} />

      {/* Eyes, sparkle, brows, blush, mouth */}
      <circle cx="36" cy="43" r="3" fill={p.eye} />
      <circle cx="52" cy="43" r="3" fill={p.eye} />
      <circle cx="35" cy="41.8" r="1.1" fill="#ffffff" />
      <circle cx="51" cy="41.8" r="1.1" fill="#ffffff" />
      <rect x="32.5" y="37" width="7" height="1.5" rx="0.7" fill={p.hairShade} />
      <rect x="48.5" y="37" width="7" height="1.5" rx="0.7" fill={p.hairShade} />
      <ellipse cx="31.5" cy="48" rx="3.4" ry="1.8" fill={p.blush} opacity="0.65" />
      <ellipse cx="56.5" cy="48" rx="3.4" ry="1.8" fill={p.blush} opacity="0.65" />
      <path
        d="M41 52 Q44 54.5 47 52"
        fill="none"
        stroke={spec.gender === 'female' ? '#d47c78' : '#b87b69'}
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Front hair & bangs */}
      <path
        d="M23 36 C23 20 33 15 44 15 C55 15 65 20 65 36 C59 31 52 29 44 29 C36 29 29 31 23 36 Z"
        fill={p.hair}
      />
      {spec.hairStyle === 'high-ponytail' && (
        <>
          <path d="M27 29 L33 37 L38 29 L45 36 L52 29 L59 37 L63 29 Z" fill={p.hair} />
          <rect x="23" y="34" width="4.5" height="19" rx="2" fill={p.hair} />
          <rect x="60.5" y="34" width="4.5" height="19" rx="2" fill={p.hair} />
        </>
      )}
      {spec.hairStyle === 'long-straight' && (
        <>
          <path d="M25 28 C33 30 39 34 42 38 L25 36 Z" fill={p.hair} />
          <path d="M63 28 C55 30 49 34 46 38 L63 36 Z" fill={p.hair} />
          <rect x="28" y="30" width="6" height="2.4" rx="1.2" fill="#f7efe0" />
        </>
      )}
      {spec.hairStyle === 'twin-buns' && (
        <>
          <rect x="27" y="27" width="34" height="9" rx="3" fill={p.hair} />
          <rect x="52" y="31" width="6.5" height="2.2" rx="1" fill={p.accent} />
        </>
      )}
      {spec.hairStyle === 'fluffy-crop' && (
        <path d="M24 34 L30 27 L35 37 L42 26 L48 37 L55 28 L64 35 L62 24 L26 24 Z" fill={p.hair} />
      )}
      {spec.hairStyle === 'parted-scholar' && (
        <>
          <path d="M24 35 C30 28 42 28 49 37 L50 25 L26 24 Z" fill={p.hair} />
          <path d="M51 26 L64 35 L62 24 Z" fill={p.hairShade} />
        </>
      )}
      {spec.hairStyle === 'wavy-wolf' && (
        <path d="M23 36 L30 28 L37 38 L45 27 L53 38 L65 35 L63 23 L25 23 Z" fill={p.hair} />
      )}

      {/* Glasses or headphones overlay */}
      {spec.accessory === 'gold-glasses-scarf' && (
        <g fill="none" stroke={p.accent} strokeWidth="1.5">
          <circle cx="36" cy="43.5" r="5.5" />
          <circle cx="52" cy="43.5" r="5.5" />
          <line x1="41.5" y1="43.5" x2="46.5" y2="43.5" />
        </g>
      )}
      {spec.accessory === 'silver-glasses-collar' && (
        <g fill="none" stroke={p.accent} strokeWidth="1.6">
          <rect x="30.5" y="39" width="11" height="8" rx="2.5" />
          <rect x="46.5" y="39" width="11" height="8" rx="2.5" />
          <line x1="41.5" y1="42.5" x2="46.5" y2="42.5" />
        </g>
      )}
      {spec.accessory === 'retro-headphones' && (
        <g>
          <path
            d="M21 41 C21 15 67 15 67 41"
            fill="none"
            stroke="#36393f"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <rect x="17" y="37" width="6.5" height="13" rx="3" fill={p.accent} />
          <rect x="64.5" y="37" width="6.5" height="13" rx="3" fill={p.accent} />
        </g>
      )}
    </svg>
  );
}

export function NewGameSetupModal({
  onConfirm,
  onCancel,
}: {
  onConfirm: (setup: NewGameSetupResult) => Promise<void> | void;
  onCancel: () => void;
}) {
  const [nickname, setNickname] = useState('北邮er');
  const [genderTab, setGenderTab] = useState<PlayerGender>('female');
  const [baseModelId, setBaseModelId] = useState<PlayerAvatarId>(DEFAULT_PLAYER_AVATAR_ID);
  const [timetable, setTimetable] = useState<V1Timetable>(() => termTimetable());
  const [addDay, setAddDay] = useState(1);
  const [addCourse, setAddCourse] = useState<CourseId>('math');
  const [addSlotIndex, setAddSlotIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const trimmedName = nickname.trim();
  const tableCheck = validateTermTimetable(timetable);
  const canStart = trimmedName.length > 0 && tableCheck.ok && !submitting;
  const defaultStyle = findOutfitStyle('default');
  const visibleAvatars = PLAYER_AVATARS.filter((item) => item.gender === genderTab);
  const selectedAvatar =
    PLAYER_AVATARS.find((item) => item.id === baseModelId) ?? PLAYER_AVATARS[0]!;

  function selectGenderTab(gender: PlayerGender) {
    setGenderTab(gender);
    if (selectedAvatar.gender !== gender) {
      const firstInGender = PLAYER_AVATARS.find((item) => item.gender === gender);
      if (firstInGender) setBaseModelId(firstInGender.id);
    }
  }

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
          locationId: COURSE_META[addCourse].locationId,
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
        baseModelId,
        outfitId: 'default',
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
            <p>
              挑选你的北邮新生形象，并配置本学期 7 天八门课程课表（每天 2–3 节、课间至少 60
              分钟，实时校验）
            </p>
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

            <div className="setup-avatar-section">
              <div className="setup-section-head">
                <span className="setup-avatar-heading">
                  选择角色形象（当前：{selectedAvatar.name} · {selectedAvatar.styleTitle}）
                </span>
                <div className="setup-gender-tabs" role="tablist" aria-label="角色性别分类">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={genderTab === 'female'}
                    className={`setup-chip${genderTab === 'female' ? ' active' : ''}`}
                    onClick={() => selectGenderTab('female')}
                  >
                    女生形象（3）
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={genderTab === 'male'}
                    className={`setup-chip${genderTab === 'male' ? ' active' : ''}`}
                    onClick={() => selectGenderTab('male')}
                  >
                    男生形象（3）
                  </button>
                </div>
              </div>

              <div className="setup-avatar-grid" role="radiogroup" aria-label="可选角色形象">
                {visibleAvatars.map((avatar) => {
                  const active = avatar.id === baseModelId;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`setup-avatar-card${active ? ' active' : ''}`}
                      onClick={() => setBaseModelId(avatar.id)}
                    >
                      <AvatarPortrait spec={avatar} />
                      <div className="setup-avatar-meta">
                        <strong>{avatar.name}</strong>
                        <span className="setup-avatar-style">{avatar.styleTitle}</span>
                        <div className="setup-avatar-tags">
                          {avatar.tags.map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </div>
                        <p>{avatar.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="setup-outfit-picker">
              <span>初始服装外观：</span>
              <span className="setup-chip active">
                <i className="setup-swatch" style={{ backgroundColor: defaultStyle.color }} />
                校园常服（进入游戏后可在活动中心商店与成就解锁更多服装并实时换装）
              </span>
            </div>
          </section>

          <section className="account-cloud-card" aria-label="课表编辑">
            <div className="setup-section-head">
              <h3>本学期课表（共 {timetable.sessions.length} 节）</h3>
              <button type="button" onClick={() => setTimetable(termTimetable())}>
                恢复预设课表
              </button>
            </div>

            {!tableCheck.ok && (
              <p role="alert" className="account-cloud-banner">
                课表校验未通过（{tableCheck.error.code}
                ）：请保证八门课程齐全、每天 2–3 节且含特色课、课间至少 60 分钟、每科至少 2
                节且计算机至少 3 节。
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
                  onChange={(e) => setAddCourse(e.target.value as CourseId)}
                >
                  {COURSE_IDS.map((courseId) => (
                    <option key={courseId} value={courseId}>
                      {COURSE_META[courseId].name}（
                      {COURSE_META[courseId].locationId === 'activity' ? '活动中心' : '教学楼'}）
                    </option>
                  ))}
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
                      {COURSE_META[s.courseId]?.name ?? s.courseId}（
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
