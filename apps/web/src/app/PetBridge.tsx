import { useEffect, useRef, useState, type ComponentType } from 'react';
import { PET_RULES, petInfo, type PetAction, type PetId, type PetState } from '../gameplay/p0';
import type { DeepReadonly } from '../gameplay/p0/model';

export type PetItemView = {
  id: PetId;
  name: string;
  foodLabel: string;
  specialLabel: string;
  affinity: number;
  food: number;
  maxFood: number;
  foodPrice: number;
  feedsLeft: number;
  canStroke: boolean;
  strokeAvailable: boolean;
  canFollow: boolean;
  canPhoto: boolean;
  photoBadge: boolean;
  following: boolean;
  bestFriend: boolean;
  title: string | null;
  special: 'head-bump' | 'high-five' | null;
};

export type PetView = {
  pets: Record<PetId, PetItemView>;
  nearbyPetId: PetId | null;
  followingPetId: PetId | null;
  canBuyFood: boolean;
  photoPetId: PetId | null;
  coins: number;
  energy: number;
  busy: boolean;
  feedback: string;
  bestFriendUnlocked: { petId: PetId; title: string } | null;
};

export type PetPanelProps = {
  view: PetView;
  onAction: (action: PetAction, petId: PetId) => void;
  onExitPhoto: () => void;
  onDismissUnlock?: () => void;
};

export type PetPanelComponent = ComponentType<PetPanelProps>;

const PET_META: Record<PetId, { name: string; foodLabel: string; specialLabel: string }> = {
  cat: { name: '校园小猫', foodLabel: '猫粮', specialLabel: '蹭蹭头' },
  dog: { name: '校园小狗', foodLabel: '狗粮', specialLabel: '击掌' },
};

export function buildPetView(params: {
  pets: DeepReadonly<PetState>;
  nearbyPetId: PetId | null;
  canBuyFood: boolean;
  photoPetId: PetId | null;
  coins: number;
  energy: number;
  busy: boolean;
  feedback: string;
  bestFriendUnlocked: { petId: PetId; title: string } | null;
}): PetView {
  const makeItem = (id: PetId): PetItemView => {
    const info = petInfo(params.pets, id);
    const meta = PET_META[id];
    return {
      id,
      name: meta.name,
      foodLabel: meta.foodLabel,
      specialLabel: meta.specialLabel,
      affinity: info.affinity,
      food: info.food,
      maxFood: PET_RULES.capacity,
      foodPrice: PET_RULES.price,
      feedsLeft: info.feedsLeft,
      canStroke: info.canStroke,
      strokeAvailable: info.strokeAvailable,
      canFollow: info.canFollow,
      canPhoto: info.canPhoto,
      photoBadge: info.photoBadge,
      following: info.following,
      bestFriend: info.bestFriend,
      title: info.title,
      special: info.special === 'head-bump' || info.special === 'high-five' ? info.special : null,
    };
  };

  return {
    pets: {
      cat: makeItem('cat'),
      dog: makeItem('dog'),
    },
    nearbyPetId: params.nearbyPetId,
    followingPetId: params.pets.following,
    canBuyFood: params.canBuyFood,
    photoPetId: params.photoPetId,
    coins: params.coins,
    energy: params.energy,
    busy: params.busy,
    feedback: params.feedback,
    bestFriendUnlocked: params.bestFriendUnlocked,
  };
}

export function petErrorMessage(code: string): string {
  const messages: Record<string, string> = {
    UNKNOWN_PET: '未找到对应的校园动物',
    PET_NOT_NEARBY: '请走近动物后再互动',
    PET_FOOD_REQUIRED: '缺少对应口粮，请先到餐厅购买',
    PET_FOOD_FULL: '该口粮已达携带上限',
    PET_AFFINITY_LOW: '好感度尚未达到该互动门槛',
    PET_AFFINITY_FULL: '好感度已满，无需继续投喂',
    PET_NOT_FOLLOWING: '当前没有该伙伴在跟随',
    DAILY_LIMIT: '今天已达到投喂次数上限',
    WRONG_LOCATION: '请前往餐厅购买动物口粮',
    INVALID_LOCATION: '当前位置无效，请移动后重试',
    INSUFFICIENT_COINS: '邮币不足',
    INSUFFICIENT_ENERGY: '体力不足，请回宿舍睡觉',
    CHALLENGE_BUSY: '课堂挑战进行中，暂不可互动',
  };
  return messages[code] ?? `宠物互动失败：${code}`;
}

/**
 * Default pet interaction overlay used in App until D's dedicated pet UI component is injected.
 * Follows the exact PetPanelProps contract designed for D integration.
 */
const PET_HINT_DURATION_MS = 2800;

export function PetInteractionPanel({
  view,
  onAction,
  onExitPhoto,
  onDismissUnlock,
}: PetPanelProps) {
  const [hint, setHint] = useState<string | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    },
    [],
  );

  const showHint = (message: string) => {
    setHint(message);
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setHint(null);
      hintTimerRef.current = null;
    }, PET_HINT_DURATION_MS);
  };

  const triggerPetAction = (action: PetAction, petId: PetId, lockedReason?: string) => {
    if (view.busy) return;
    if (lockedReason) {
      showHint(lockedReason);
      return;
    }
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setHint(null);
    onAction(action, petId);
  };

  if (view.photoPetId) {
    const pet = view.pets[view.photoPetId];
    return (
      <section
        className="pet-photo-overlay"
        aria-label="宠物合照模式"
        onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
      >
        <div className="pet-photo-bar">
          <div>
            <strong>合照模式 · {pet.name}</strong>
            <span>
              {pet.photoBadge ? '已点亮永久合照徽章' : '合照进行中'}
              {pet.title ? ` · ${pet.title}` : ''}
            </span>
          </div>
          <button type="button" onClick={onExitPhoto}>
            退出合照（Esc）
          </button>
        </div>
      </section>
    );
  }

  const nearby = view.nearbyPetId ? view.pets[view.nearbyPetId] : null;
  const follower = view.followingPetId ? view.pets[view.followingPetId] : null;
  const hasContent =
    Boolean(nearby) ||
    view.canBuyFood ||
    Boolean(follower) ||
    Boolean(view.bestFriendUnlocked) ||
    Boolean(view.feedback) ||
    Boolean(hint);

  const energyReason = view.energy === 0 ? '体力不足，请先回宿舍睡觉后再互动' : undefined;
  const strokeReason =
    energyReason ??
    (nearby && !nearby.canStroke
      ? `好感度不足：当前 ${nearby.affinity}/100，达到 30 即可解锁「抚摸」`
      : undefined);
  const followReason =
    energyReason ??
    (nearby && !nearby.canFollow
      ? `好感度不足：当前 ${nearby.affinity}/100，达到 60 即可解锁「一起走」`
      : undefined);
  const photoReason =
    energyReason ??
    (nearby && !nearby.canPhoto
      ? `好感度不足：当前 ${nearby.affinity}/100，达到 80 即可解锁「合照」`
      : undefined);

  if (!hasContent) return null;

  return (
    <aside
      className="pet-panel"
      aria-label="校园宠物互动"
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
    >
      {view.bestFriendUnlocked && (
        <div className="pet-unlock-banner" role="status">
          <strong>解锁称号：{view.bestFriendUnlocked.title}</strong>
          {onDismissUnlock && (
            <button type="button" onClick={onDismissUnlock}>
              知道了
            </button>
          )}
        </div>
      )}

      {nearby && (
        <div className="pet-card">
          <div className="pet-card-head">
            <strong>{nearby.name}</strong>
            <span>好感 {nearby.affinity}/100</span>
            {nearby.title && <span className="pet-badge">{nearby.title}</span>}
            {nearby.photoBadge && <span className="pet-badge">合照纪念</span>}
          </div>
          <p className="pet-meta">
            {nearby.foodLabel} {nearby.food}/{nearby.maxFood} · 今日可投喂 {nearby.feedsLeft} 次
          </p>
          <div className="pet-actions">
            <button
              type="button"
              disabled={view.busy}
              aria-disabled={Boolean(energyReason) || undefined}
              className={energyReason ? 'is-locked' : undefined}
              onClick={() => triggerPetAction('feed', nearby.id, energyReason)}
            >
              投喂{nearby.foodLabel}
            </button>
            <button
              type="button"
              disabled={view.busy}
              aria-disabled={Boolean(strokeReason) || undefined}
              className={strokeReason ? 'is-locked' : undefined}
              onClick={() => triggerPetAction('stroke', nearby.id, strokeReason)}
            >
              抚摸{nearby.strokeAvailable ? ' (+5)' : ''}
            </button>
            {nearby.following ? (
              <button
                type="button"
                disabled={view.busy}
                onClick={() => triggerPetAction('dismiss', nearby.id)}
              >
                停止跟随
              </button>
            ) : (
              <button
                type="button"
                disabled={view.busy}
                aria-disabled={Boolean(followReason) || undefined}
                className={followReason ? 'is-locked' : undefined}
                onClick={() => triggerPetAction('follow', nearby.id, followReason)}
              >
                一起走
              </button>
            )}
            <button
              type="button"
              disabled={view.busy}
              aria-disabled={Boolean(photoReason) || undefined}
              className={photoReason ? 'is-locked' : undefined}
              onClick={() => triggerPetAction('photo', nearby.id, photoReason)}
            >
              合照
            </button>
            {nearby.bestFriend && (
              <button
                type="button"
                disabled={view.busy}
                aria-disabled={Boolean(energyReason) || undefined}
                className={energyReason ? 'is-locked' : undefined}
                onClick={() => triggerPetAction('special', nearby.id, energyReason)}
              >
                {nearby.specialLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {follower && follower.id !== nearby?.id && (
        <div className="pet-card pet-follower-bar">
          <span>
            正在跟随：<strong>{follower.name}</strong>
            {follower.title ? `（${follower.title}）` : ''}
          </span>
          <button
            type="button"
            disabled={view.busy}
            onClick={() => onAction('dismiss', follower.id)}
          >
            停止跟随
          </button>
        </div>
      )}

      {view.canBuyFood && (
        <div className="pet-card pet-shop-bar">
          <span>餐厅口粮（{PET_RULES.price} 邮币/份）</span>
          <div className="pet-actions">
            <button
              type="button"
              disabled={view.busy || view.energy === 0}
              onClick={() => onAction('buy', 'cat')}
            >
              买猫粮（{view.pets.cat.food}/{view.pets.cat.maxFood}）
            </button>
            <button
              type="button"
              disabled={view.busy || view.energy === 0}
              onClick={() => onAction('buy', 'dog')}
            >
              买狗粮（{view.pets.dog.food}/{view.pets.dog.maxFood}）
            </button>
          </div>
        </div>
      )}

      {hint && (
        <p className="pet-hint-toast" role="status" aria-live="polite">
          {hint}
        </p>
      )}

      {view.feedback && (
        <p className="pet-feedback" role="status">
          {view.feedback}
        </p>
      )}
    </aside>
  );
}
