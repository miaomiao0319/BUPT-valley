import { attendanceInfo, eventBoard, growth, P1_RULES, type Snapshot } from '../p0';
import type { Outfit } from '../../ui/CampusCollection';
import type { Action, AttendanceNotice, BoardItem } from '../../ui/CampusFeatures';

export interface OutfitStyle {
  id: string;
  color: string;
  trimColor: string;
  condition: string;
}

export const OUTFIT_STYLES: Readonly<Record<string, OutfitStyle>> = {
  default: {
    id: 'default',
    color: '#f0e8d7',
    trimColor: '#684752',
    condition: '初始自带',
  },
  hoodie: {
    id: 'hoodie',
    color: '#4f78a8',
    trimColor: '#223a54',
    condition: '在学生活动中心花费 30 邮币购买',
  },
  scholar: {
    id: 'scholar',
    color: '#2f5d50',
    trimColor: '#d6aa6f',
    condition: '获得任意单科满分奖章解锁（免费领取）',
  },
  friend: {
    id: 'friend',
    color: '#d9a441',
    trimColor: '#6e4b1c',
    condition: '任意校园宠物好感度达到 80 解锁（免费领取）',
  },
  volunteer: {
    id: 'volunteer',
    color: '#d47f92',
    trimColor: '#5c2f3b',
    condition: '参加过校园活动解锁（免费领取）',
  },
};

export function findOutfitStyle(outfitId: string): OutfitStyle {
  return OUTFIT_STYLES[outfitId] ?? OUTFIT_STYLES.default!;
}

export function formatMinute(minute: number): string {
  const safe = Math.max(0, Math.min(1439, Math.floor(minute)));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export function placeLabel(locationId: string): string {
  const labels: Record<string, string> = {
    teaching: '教学实验综合楼',
    activity: '学生活动中心',
    canteen: '学生餐厅',
    cafeteria: '学生餐厅',
    student: '学生餐厅',
    dorm: '学生宿舍',
    'north-dorm-a': '学生宿舍',
    'south-dorm-a': '学生宿舍',
    flavor: '风味餐厅',
  };
  return labels[locationId] ?? locationId;
}

export function badgeLabel(badgeId: string): string {
  const labels: Record<string, string> = {
    'course:physics': '大学物理满分奖章',
    'course:art': '艺术鉴赏满分奖章',
    'course:chinese': '大学语文满分奖章',
    'course:politics': '思政满分奖章',
    'course:math': '高等数学满分奖章',
    'course:pe': '大学体育满分奖章',
    'course:computer': '计算机基础满分奖章',
    'course:english': '英语满分奖章',
    'semester:all-complete': '全科达成徽章',
    'semester:repeat': '留级纪念徽章',
    'photo:cat': '校园小猫合照徽章',
    'photo:dog': '校园小狗合照徽章',
    'friend:cat': '猫咪挚友徽章',
    'friend:dog': '小狗挚友徽章',
  };
  return labels[badgeId] ?? badgeId;
}

export function buildAttendanceView(
  snapshot: Snapshot,
  currentLocationId: string | null,
): {
  notices: AttendanceNotice[];
  cards: number;
  exchangeCondition: string;
  exchange: Action;
  corrections: Action[];
  leave: Action[];
} {
  const campus = snapshot.campus;
  const names = new Map(snapshot.courses.timetable.names.map((n) => [n.courseId, n.name]));
  const cards = campus && campus.redeemed && campus.makeup === null ? 1 : 0;
  const noEnergy = snapshot.resources.energy === 0;

  const notices: AttendanceNotice[] = [];
  const corrections: Action[] = [];
  const leave: Action[] = [];

  for (const session of snapshot.courses.timetable.sessions) {
    const info = attendanceInfo(snapshot, session.sessionId);
    if (!info) continue;
    const courseName = names.get(session.courseId) ?? session.courseId;

    if (session.day === snapshot.clock.day && info.notified) {
      let unavailableReason: string | undefined;
      if (!info.open) {
        unavailableReason = `点名将于 ${formatMinute(info.start)} 开启`;
      } else if (currentLocationId !== session.locationId) {
        unavailableReason = `需前往${placeLabel(session.locationId)}签到`;
      } else if (noEnergy) {
        unavailableReason = '体力不足，请先回宿舍睡觉';
      }
      notices.push({
        id: `checkin:${session.sessionId}`,
        course: courseName,
        deadline: formatMinute(info.end),
        status: 'pending',
        revision: `${info.open}:${currentLocationId ?? ''}:${snapshot.resources.energy}`,
        ...(unavailableReason ? { unavailableReason } : {}),
      });
    }

    if (info.status === 'absent') {
      const reason = !campus
        ? '当前模式不支持补签卡'
        : cards < 1
          ? '请先兑换补签卡'
          : noEnergy
            ? '体力不足，请先回宿舍睡觉'
            : undefined;
      corrections.push({
        id: `correct:${session.sessionId}`,
        label: `补签 · 第${session.day}天 ${courseName}`,
        confirm: `确认使用补签卡补签「第${session.day}天 ${courseName}」？（不加知识、不重开挑战）`,
        revision: `${cards}:${snapshot.resources.energy}`,
        ...(reason ? { reason } : {}),
      });
    }

    const canRequestLeaveWindow =
      info.status === 'pending' &&
      (session.day > snapshot.clock.day ||
        (session.day === snapshot.clock.day && snapshot.clock.minuteOfDay < info.start));
    if (canRequestLeaveWindow) {
      const reason = !campus
        ? '当前模式不支持请假'
        : campus.leave !== null
          ? '本学期请假次数已用完'
          : noEnergy
            ? '体力不足，请先回宿舍睡觉'
            : undefined;
      leave.push({
        id: `leave:${session.sessionId}`,
        label: `请假 · 第${session.day}天 ${courseName}`,
        confirm: `确认对「第${session.day}天 ${courseName}」申请请假？（每学期限 1 次，不计入出勤分母）`,
        revision: `${campus?.leave ?? 'none'}:${snapshot.resources.energy}`,
        ...(reason ? { reason } : {}),
      });
    }
  }

  const exchangeReason = !campus
    ? '当前模式不支持兑换补签卡'
    : campus.redeemed
      ? '本学期已兑换过补签卡'
      : noEnergy
        ? '体力不足，请先回宿舍睡觉'
        : snapshot.resources.campusExp < P1_RULES.makeupCost
          ? `校园经验不足（需 ${P1_RULES.makeupCost} 经验）`
          : undefined;

  const exchange: Action = {
    id: 'exchange:card',
    label: `兑换补签卡（${P1_RULES.makeupCost} 经验）`,
    confirm: `确认消耗 ${P1_RULES.makeupCost} 校园经验兑换 1 张补签卡？（每学期限 1 次）`,
    revision: `${snapshot.resources.campusExp}:${campus?.redeemed ? '1' : '0'}:${snapshot.resources.energy}`,
    ...(exchangeReason ? { reason: exchangeReason } : {}),
  };

  return {
    notices,
    cards,
    exchangeCondition: `每学期限兑换 1 次，消耗 ${P1_RULES.makeupCost} 校园经验，用于补签当学期已缺勤的普通课（不加知识、不重开挑战）。`,
    exchange,
    corrections,
    leave,
  };
}

export function buildOutfitView(snapshot: Snapshot, currentLocationId: string | null): Outfit[] {
  const { wardrobe } = growth(snapshot);
  const atActivity = currentLocationId === snapshot.rules.activityLocationId;
  return wardrobe.map((item) => {
    const style = findOutfitStyle(item.id);
    const needsLocation = item.cost > 0 && !item.owned && !atActivity;
    return {
      id: item.id,
      name: item.name,
      color: style.color,
      trimColor: style.trimColor,
      price: item.cost,
      condition: needsLocation ? `${style.condition}（当前未在活动中心）` : style.condition,
      unlocked: item.eligible && !needsLocation,
      owned: item.owned,
      equipped: item.equipped,
    };
  });
}

export function buildBoardItems(snapshot: Snapshot, currentLocationId: string | null): BoardItem[] {
  const noEnergy = snapshot.resources.energy === 0;
  const items: BoardItem[] = eventBoard(snapshot).map((ev) => {
    const atPlace = ev.global || currentLocationId === ev.locationId;
    const rewardText = `校园经验 +${ev.exp}${ev.coins > 0 ? `，邮币 +${ev.coins}` : ''}`;
    if (noEnergy) {
      return {
        id: ev.id,
        title: `${ev.title}（${ev.global ? '全校' : placeLabel(ev.locationId)}）`,
        category: '任务',
        description: `当日随机校园事件。奖励：${rewardText}。`,
        status: 'blocked',
        reason: '体力不足，请先回宿舍睡觉',
      };
    }
    if (!atPlace) {
      return {
        id: ev.id,
        title: `${ev.title}（${ev.global ? '全校' : placeLabel(ev.locationId)}）`,
        category: '任务',
        description: `当日随机校园事件。奖励：${rewardText}。请前往${ev.global ? '全校' : placeLabel(ev.locationId)}参加。`,
        status: 'blocked',
        reason: `需前往${ev.global ? '全校' : placeLabel(ev.locationId)}参加`,
      };
    }
    return {
      id: ev.id,
      title: `${ev.title}（${ev.global ? '全校' : placeLabel(ev.locationId)}）`,
      category: '任务',
      description: `当日随机校园事件。奖励：${rewardText}。`,
      status: 'available',
      action: {
        id: `event:join:${ev.id}`,
        label: '参与事件',
        confirm: `确认参与「${ev.title}」？（${rewardText}）`,
      },
    };
  });

  const today = snapshot.days[snapshot.clock.day - 1];
  const atActivity = currentLocationId === snapshot.rules.activityLocationId;
  const activityDone = (today?.activities ?? 0) >= 1;
  const jobDone = (today?.jobs ?? 0) >= 1;

  items.push({
    id: 'daily-campus-activity',
    title: `校园社团活动（${placeLabel(snapshot.rules.activityLocationId)}）`,
    category: '活动',
    description: '每日可在学生活动中心参加 1 次校园活动，提升校园经验并解锁「志愿者马甲」资格。',
    status: activityDone ? 'completed' : !atActivity || noEnergy ? 'blocked' : 'available',
    ...(!activityDone && noEnergy
      ? { reason: '体力不足，请先回宿舍睡觉' }
      : !activityDone && !atActivity
        ? { reason: `需前往${placeLabel(snapshot.rules.activityLocationId)}参加` }
        : {}),
    ...(!activityDone && atActivity && !noEnergy
      ? {
          action: {
            id: 'activity:campus',
            label: '参加校园活动',
            confirm: '确认参加今日校园活动？',
          },
        }
      : {}),
  });

  items.push({
    id: 'daily-campus-job',
    title: `勤工助学兼职（${placeLabel(snapshot.rules.activityLocationId)}）`,
    category: '兼职',
    description: '每日可在学生活动中心完成 1 次校园兼职，赚取邮币与校园经验。',
    status: jobDone ? 'completed' : !atActivity || noEnergy ? 'blocked' : 'available',
    ...(!jobDone && noEnergy
      ? { reason: '体力不足，请先回宿舍睡觉' }
      : !jobDone && !atActivity
        ? { reason: `需前往${placeLabel(snapshot.rules.activityLocationId)}参加` }
        : {}),
    ...(!jobDone && atActivity && !noEnergy
      ? {
          action: {
            id: 'activity:part-time',
            label: '完成校园兼职',
            confirm: '确认完成今日校园兼职？',
          },
        }
      : {}),
  });

  return items;
}

export function buildSemesterSummary(snapshot: Snapshot) {
  const report = growth(snapshot);
  const currentTerm =
    report.terms.find((term) => term.semesterId === snapshot.semester.semesterId) ??
    report.terms[report.terms.length - 1] ??
    null;
  return {
    currentTerm,
    badges: report.badges.map((id) => ({ id, label: badgeLabel(id) })),
    totalTerms: report.terms.length,
  };
}
