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
  price: number;
  condition: string;
  unlocked: boolean;
  owned: boolean;
  equipped: boolean;
};
export function OutfitPanel({
  items,
  balance,
  wardrobe,
  ...commands
}: PanelCommands & {
  items: readonly Outfit[];
  balance: number;
  wardrobe: boolean;
}) {
  const visible = wardrobe ? items.filter((item) => item.owned) : items;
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
  return (
    <CampusService
      title={wardrobe ? '衣柜' : '服装商店'}
      {...commands}
      actions={actions}
      details={
        <>
          <p>邮币 {balance} · 服装仅改变外观。</p>
          {visible.map((item) => (
            <article key={item.id} className="campus-outfit">
              <i aria-hidden="true" style={{ backgroundColor: item.color }} />
              <span>
                {item.name} · {item.price} 邮币 · {item.condition} ·{' '}
                {item.equipped
                  ? '已装备'
                  : item.owned
                    ? '已拥有'
                    : item.unlocked
                      ? '可购买'
                      : '未解锁'}
              </span>
            </article>
          ))}
        </>
      }
    />
  );
}
