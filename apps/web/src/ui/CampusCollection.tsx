import { useState, type ReactNode } from 'react';
import {
  CampusService,
  type Action,
  type CommandContext,
  type CommandResult,
} from './CampusFeatures';
import './campus-collection.css';

export const campusEvents = [
  [
    'lost-freshman',
    '迷路的新生',
    '教学楼附近',
    '一位新生正在寻找教室。',
    '帮忙指路',
    '10 分钟，经验 +10',
  ],
  [
    'lost-card',
    '遗失的校园卡',
    '校园道路',
    '路边有一张遗落的校园卡。',
    '协助寻找失主',
    '15 分钟，经验 +15',
  ],
  [
    'library-help',
    '图书馆求助',
    '图书馆',
    '值班同学正在整理归还的资料。',
    '协助整理资料',
    '15 分钟，经验 +10',
  ],
  [
    'green-campus',
    '校园环保行动',
    '公共区域',
    '志愿者正在清理步道。',
    '帮忙清理垃圾',
    '体力 −5，经验 +10',
  ],
  [
    'course-question',
    '同学的难题',
    '教学楼',
    '同学在一道课程练习上卡住了。',
    '帮助解答课程问题',
    '15 分钟，对应课程知识 +5',
  ],
  [
    'meal-surprise',
    '食堂的小惊喜',
    '食堂',
    '食堂窗口提供一份额外餐食。',
    '接受额外餐食',
    '饱腹 +10',
  ],
  [
    'parcel-help',
    '快递互助',
    '宿舍附近',
    '同学需要人帮忙领一件快递。',
    '帮同学取快递',
    '10 分钟，体力 −5，经验 +15',
  ],
  [
    'cat-encounter',
    '偶遇校园猫',
    '公共区域',
    '一只猫在路边晒太阳。',
    '停下观察猫咪',
    '5 分钟，经验 +5',
  ],
].map(([id, title, place, description, label, effect]) => ({
  id: id!,
  title: title!,
  place: place!,
  description: description!,
  options: [
    { id: 'participate', label: label!, effect: effect! },
    { id: 'ignore', label: '忽略', effect: '' },
  ],
}));

type PanelCommands = {
  commandContext: CommandContext;
  onCommand: (
    id: string,
    request?: { sessionId: string; requestId: string },
  ) => Promise<CommandResult>;
  onClose: () => void;
};

export type CatView = {
  name: string;
  appearance: string;
  affinity: number;
  food: number;
  feedRemaining: number;
  following: boolean;
  photo?: { player: string; time: string; place: string; badge?: string };
  reasons?: Partial<Record<'observe' | 'feed' | 'pet' | 'follow' | 'photo', string>>;
};
export function CatPanel({ cat, ...commands }: PanelCommands & { cat: CatView }) {
  const actions: Action[] = [
    { id: 'observe', label: '观察', repeatable: true },
    {
      id: 'feed',
      label: '投喂',
      repeatable: true,
      ...(cat.food < 1
        ? { reason: '猫粮不足' }
        : cat.feedRemaining < 1
          ? { reason: '投喂次数已用完' }
          : {}),
    },
    {
      id: 'pet',
      label: '抚摸',
      repeatable: true,
      ...(cat.affinity < 30 && { reason: '需要 30 好感度' }),
    },
    {
      id: 'follow',
      label: cat.following ? '取消跟随' : '跟随',
      repeatable: true,
      revision: String(cat.following),
      ...(cat.affinity < 60 && !cat.following && { reason: '需要 60 好感度' }),
    },
    {
      id: 'photo',
      label: '合照',
      ...(cat.photo
        ? { reason: '已收藏合照' }
        : cat.affinity < 80
          ? { reason: '需要 80 好感度' }
          : {}),
    },
  ];
  return (
    <CampusService
      title="校园猫咪"
      {...commands}
      actions={actions.map((action) => {
        const reason = cat.reasons?.[action.id as keyof NonNullable<CatView['reasons']>];
        return reason ? { ...action, reason } : action;
      })}
      details={
        <>
          <p>
            <strong>{cat.name}</strong> · {cat.appearance}
          </p>
          <p>
            好感度 {cat.affinity}/100 · 猫粮 {cat.food} · 剩余投喂 {cat.feedRemaining}
          </p>
          {cat.photo && (
            <figure className="campus-keepsake">
              <div aria-hidden="true">▦ ◇ ▦</div>
              <figcaption>
                {cat.name}与{cat.photo.player} · {cat.photo.time} · {cat.photo.place}
                {cat.photo.badge && ` · 奖章：${cat.photo.badge}`}
              </figcaption>
            </figure>
          )}
        </>
      }
    />
  );
}

export type Outfit = {
  id: string;
  name: string;
  color: string;
  trimColor?: string;
  price: number;
  condition: string;
  unlocked: boolean;
  owned: boolean;
  equipped: boolean;
};

function OutfitGarmentIcon({ outfit }: { outfit: Outfit }) {
  const main = outfit.color;
  const trim = outfit.trimColor ?? '#4a5c52';
  return (
    <svg className="campus-outfit-garment" viewBox="0 0 64 60" aria-hidden="true">
      {outfit.id === 'volunteer' ? (
        <>
          <path
            d="M16 14 L24 10 L40 10 L48 14 L58 24 L50 32 L45 27 L45 52 L19 52 L19 27 L14 32 L6 24 Z"
            fill="#f8faf5"
            stroke="#d5dfd3"
            strokeWidth="1.5"
          />
          <path d="M20 12 L29 12 L31 52 L19 52 Z" fill={main} />
          <path d="M44 12 L35 12 L33 52 L45 52 Z" fill={main} />
          <path d="M29 12 L32 24 L35 12" fill="none" stroke={trim} strokeWidth="2" />
          <rect x="36" y="29" width="6" height="5" rx="1" fill={trim} opacity="0.85" />
        </>
      ) : (
        <>
          <path
            d="M18 12 L25 9 L32 16 L39 9 L46 12 L58 23 L50 33 L45 28 L45 52 L19 52 L19 28 L14 33 L6 23 Z"
            fill={main}
          />
          {outfit.id === 'hoodie' && (
            <>
              <path d="M22 12 C26 19 38 19 42 12 L39 20 C35 23 29 23 25 20 Z" fill={trim} />
              <line
                x1="29"
                y1="20"
                x2="28"
                y2="32"
                stroke="#f8faf5"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <line
                x1="35"
                y1="20"
                x2="36"
                y2="32"
                stroke="#f8faf5"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <path d="M23 39 L41 39 L43 48 L21 48 Z" fill={trim} opacity="0.3" />
            </>
          )}
          {outfit.id === 'scholar' && (
            <>
              <path d="M25 10 L32 23 L39 10 Z" fill="#f8faf5" />
              <path d="M22 12 L31 27 L27 28 L19 16 Z" fill={trim} />
              <path d="M42 12 L33 27 L37 28 L45 16 Z" fill={trim} />
              <circle cx="32" cy="32" r="1.7" fill={trim} />
              <circle cx="32" cy="39" r="1.7" fill={trim} />
              <rect x="36" y="25" width="5" height="3.5" rx="0.8" fill={trim} />
            </>
          )}
          {outfit.id === 'friend' && (
            <>
              <path
                d="M22 11 C26 18 38 18 42 11 C42 17 37 21 32 21 C27 21 22 17 22 11 Z"
                fill="#fff7e6"
              />
              <rect x="31" y="20" width="2" height="32" fill={trim} opacity="0.85" />
              <circle cx="38" cy="31" r="2.4" fill={trim} />
              <circle cx="35.8" cy="28.2" r="1" fill={trim} />
              <circle cx="38" cy="27.4" r="1" fill={trim} />
              <circle cx="40.2" cy="28.2" r="1" fill={trim} />
            </>
          )}
          {outfit.id !== 'hoodie' && outfit.id !== 'scholar' && outfit.id !== 'friend' && (
            <>
              <path d="M25 10 L32 19 L39 10 Z" fill="#f8faf5" />
              <rect x="30.8" y="18" width="2.4" height="34" fill={trim} opacity="0.7" />
            </>
          )}
        </>
      )}
    </svg>
  );
}

function DefaultOutfitPreview({ outfit }: { outfit: Outfit }) {
  const main = outfit.color;
  const trim = outfit.trimColor ?? '#4a5c52';
  return (
    <svg
      className="campus-outfit-avatar"
      viewBox="0 0 88 96"
      role="img"
      aria-label={`${outfit.name}上身预览`}
    >
      <rect x="2" y="2" width="84" height="92" rx="12" fill="#edf4ea" />
      <path d="M18 92 C19 72 29 66 44 66 C59 66 69 72 70 92 Z" fill={main} />
      <path d="M35 66 L44 76 L53 66 Z" fill="#f8faf5" />
      <rect x="42.5" y="75" width="3" height="17" fill={trim} opacity="0.75" />
      <rect x="39" y="57" width="10" height="11" rx="4" fill="#f5d7c4" />
      <rect x="25" y="23" width="38" height="38" rx="16" fill="#f5d7c4" />
      <path
        d="M23 36 C23 20 33 15 44 15 C55 15 65 20 65 36 C59 31 52 29 44 29 C36 29 29 31 23 36 Z"
        fill="#4a3b34"
      />
      <circle cx="36" cy="43" r="2.8" fill="#30473a" />
      <circle cx="52" cy="43" r="2.8" fill="#30473a" />
      <path
        d="M41 52 Q44 54.5 47 52"
        fill="none"
        stroke="#c97b6d"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function OutfitPanel({
  items,
  balance,
  wardrobe,
  renderPreview,
  ...commands
}: PanelCommands & {
  items: readonly Outfit[];
  balance: number;
  wardrobe: boolean;
  renderPreview?: (outfit: Outfit) => ReactNode;
}) {
  const visible = wardrobe ? items.filter((item) => item.owned) : items;
  const [previewId, setPreviewId] = useState<string | null>(null);
  const selected =
    visible.find((item) => item.id === previewId) ??
    visible.find((item) => item.equipped) ??
    visible[0];

  const actions: Action[] = visible.map((item) =>
    wardrobe
      ? {
          id: `equip:${item.id}`,
          label:
            item.id === 'uniform' || item.id === 'default' ? '恢复默认服装' : `装备${item.name}`,
          repeatable: true,
          ...(item.equipped ? { reason: '已装备' } : !item.unlocked ? { reason: '尚未解锁' } : {}),
        }
      : {
          id: `buy:${item.id}`,
          label: `购买${item.name}`,
          confirm: `确认花费 ${item.price} 邮币购买${item.name}？`,
          revision: String(item.price),
          ...(item.owned
            ? { reason: '已拥有' }
            : !item.unlocked
              ? { reason: item.condition }
              : balance < item.price
                ? { reason: '余额不足' }
                : {}),
        },
  );

  const statusBadge = (item: Outfit) =>
    item.equipped
      ? '已装备'
      : item.owned
        ? '已拥有'
        : item.unlocked
          ? item.price > 0
            ? `${item.price} 邮币`
            : '可领取'
          : '未解锁';

  return (
    <CampusService
      title={wardrobe ? '衣柜' : '服装商店'}
      {...commands}
      actions={actions}
      details={
        <div className="campus-outfit-showcase">
          <p className="campus-outfit-summary">
            邮币 <strong>{balance}</strong> · 点击任意款式即可预览上身效果，服装仅改变外观。
          </p>

          {selected && (
            <section className="campus-outfit-layout" aria-label="衣服展示与试穿">
              <div className="campus-outfit-stage">
                <div className="campus-outfit-stage-figure">
                  {renderPreview ? (
                    renderPreview(selected)
                  ) : (
                    <DefaultOutfitPreview outfit={selected} />
                  )}
                </div>
                <div className="campus-outfit-stage-meta">
                  <h3>{selected.name}</h3>
                  <div className="campus-outfit-swatches">
                    <span className="campus-outfit-swatch">
                      <i style={{ backgroundColor: selected.color }} aria-hidden="true" />
                      主色
                    </span>
                    {selected.trimColor && (
                      <span className="campus-outfit-swatch">
                        <i style={{ backgroundColor: selected.trimColor }} aria-hidden="true" />
                        配饰
                      </span>
                    )}
                    <span className="campus-outfit-price">
                      {selected.price > 0 ? `${selected.price} 邮币` : '免费'}
                    </span>
                  </div>
                  <p className="campus-outfit-condition">{selected.condition}</p>
                </div>
              </div>

              <div className="campus-outfit-catalog">
                <div className="campus-outfit-catalog-head">
                  <h3>款式展示</h3>
                  <span>点击切换试穿</span>
                </div>
                <div className="campus-outfit-grid">
                  {visible.map((item) => {
                    const active = item.id === selected.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`campus-outfit-card${active ? ' is-selected' : ''}`}
                        aria-pressed={active}
                        onClick={() => setPreviewId(item.id)}
                      >
                        <OutfitGarmentIcon outfit={item} />
                        <strong>{item.name}</strong>
                        <span className="campus-outfit-pill">{statusBadge(item)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          <div className="campus-outfit-section-head">
            <h3>{wardrobe ? '衣柜换装' : '服装购买与领取'}</h3>
            <span>
              {wardrobe ? '选择已拥有的服装立即穿戴' : '试穿满意且满足条件后，可在下方购买或领取'}
            </span>
          </div>
        </div>
      }
    />
  );
}
