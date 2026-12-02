import type { PlannedGroupKey, TaskItem, TaskMyDayEntry } from '../types/planner';

/** 默认任务时区，与后端 app.tasks.zone-id 保持一致。 */
export const DEFAULT_ZONE_ID = 'Asia/Shanghai';

const WEEKDAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

export const PLANNED_GROUP_LABELS: Record<PlannedGroupKey, string> = {
  OVERDUE: '逾期',
  TODAY: '今天',
  TOMORROW: '明天',
  THIS_WEEK: '本周',
  LATER: '以后',
};

export const PLANNED_GROUP_ORDER: PlannedGroupKey[] = [
  'OVERDUE',
  'TODAY',
  'TOMORROW',
  'THIS_WEEK',
  'LATER',
];

/** 获取指定 Instant 在给定 IANA 时区下的 yyyy-mm-dd 日历日期。 */
export function formatDayInZone(date: Date, zoneId = DEFAULT_ZONE_ID): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zoneId,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/** 获取给定 IANA 时区的今日日期字符串（yyyy-mm-dd）。 */
export function getTodayString(zoneId = DEFAULT_ZONE_ID, now = new Date()): string {
  return formatDayInZone(now, zoneId);
}

/** 对 yyyy-mm-dd 日历日期增减天数（纯 UTC 日历运算，避免本地夏令时偏移）。 */
export function addDays(dayStr: string, offsetDays: number): string {
  const [y, m, d] = dayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

/** 返回给定日期对应的星期几名称，如「星期三」。 */
export function getWeekdayLabel(dayStr: string): string {
  const [y, m, d] = dayStr.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return WEEKDAY_NAMES[weekday] ?? '';
}

/** 返回给定日期下一周的周一（yyyy-mm-dd），与 Java TemporalAdjusters.next(MONDAY) 一致。 */
export function getNextMonday(dayStr: string): string {
  const [y, m, d] = dayStr.split('-').map(Number);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=周日 .. 6=周六
  const daysUntilMonday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
  return addDays(dayStr, daysUntilMonday);
}

/** 计算某个日历天在指定 IANA 时区零点对应的 UTC 毫秒时间戳。 */
export function getDayStartUtcMs(dayStr: string, zoneId = DEFAULT_ZONE_ID): number {
  const [y, m, d] = dayStr.split('-').map(Number);
  const utcMidnight = Date.UTC(y, m - 1, d, 0, 0, 0);
  // 通过在该时刻格式化时区部件反推时区偏移，兼容无 DST 与有 DST 的常见 IANA 时区
  const probe = new Date(utcMidnight);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zoneId,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(probe);

  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const zonedAtUtcMidnight = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
  const offsetMs = zonedAtUtcMidnight - utcMidnight;
  return utcMidnight - offsetMs;
}

/** 格式化到期日展示文本：支持今天/明天/昨天快捷语义及跨年显示。 */
export function formatDueDateLabel(dueDate: string | null, todayStr: string): string {
  if (!dueDate) {
    return '';
  }
  if (dueDate === todayStr) {
    return '今天';
  }
  if (dueDate === addDays(todayStr, 1)) {
    return '明天';
  }
  if (dueDate === addDays(todayStr, -1)) {
    return '昨天';
  }
  const [year, month, day] = dueDate.split('-').map(Number);
  const todayYear = Number(todayStr.slice(0, 4));
  return year === todayYear ? `${month}月${day}日` : `${year}年${month}月${day}日`;
}

/** 格式化顶部日期副标题，如「12月2日 · 星期三」。 */
export function formatHeaderDate(dayStr: string): string {
  const [, month, day] = dayStr.split('-').map(Number);
  return `${month}月${day}日 · ${getWeekdayLabel(dayStr)}`;
}

/** 判断任务到期日是否已逾期（严格早于今日且未完成）。 */
export function isOverdue(task: TaskItem, todayStr: string): boolean {
  return task.completedAt === null && task.dueDate !== null && task.dueDate < todayStr;
}

/** 提取计划视图调度日期：优先取 dueDate，否则取 remindAt 在目标时区的日期。 */
export function getScheduledDay(task: TaskItem, zoneId = DEFAULT_ZONE_ID): string | null {
  if (task.dueDate) {
    return task.dueDate;
  }
  if (task.remindAt) {
    const parsed = new Date(task.remindAt);
    if (!Number.isNaN(parsed.getTime())) {
      return formatDayInZone(parsed, zoneId);
    }
  }
  return null;
}

/** 判定计划任务归属的日期分组。 */
export function resolvePlannedGroup(scheduledDay: string | null, todayStr: string): PlannedGroupKey {
  if (!scheduledDay) {
    return 'LATER';
  }
  if (scheduledDay < todayStr) {
    return 'OVERDUE';
  }
  if (scheduledDay === todayStr) {
    return 'TODAY';
  }
  if (scheduledDay === addDays(todayStr, 1)) {
    return 'TOMORROW';
  }
  return scheduledDay < getNextMonday(todayStr) ? 'THIS_WEEK' : 'LATER';
}

/**
 * 计算今日「我的一天」包含的任务 ID 集合。
 * 规则与后端 TaskMapper.SELECT_MY_DAY 完全一致：
 * 1) task_my_day 今日显式 INCLUDE；或
 * 2) 今日无显式记录且 due_date == today，且（未完成 或 完成时间 >= 今日零点）。
 */
export function computeMyDayTaskIds(
  tasks: TaskItem[],
  myDayEntries: TaskMyDayEntry[],
  todayStr: string,
  zoneId = DEFAULT_ZONE_ID,
): Set<number> {
  const todayMap = new Map<number, boolean>();
  for (const entry of myDayEntries) {
    if (entry.day === todayStr) {
      todayMap.set(entry.taskId, entry.included);
    }
  }
  const dayStartMs = getDayStartUtcMs(todayStr, zoneId);
  const result = new Set<number>();

  for (const task of tasks) {
    const explicit = todayMap.get(task.id);
    if (explicit === true) {
      result.add(task.id);
      continue;
    }
    if (explicit === false) {
      continue;
    }
    if (task.dueDate === todayStr) {
      if (task.completedAt === null) {
        result.add(task.id);
      } else {
        const completedMs = Date.parse(task.completedAt);
        if (!Number.isNaN(completedMs) && completedMs >= dayStartMs) {
          result.add(task.id);
        }
      }
    }
  }
  return result;
}

/**
 * 计算今日「我的一天 · 昨日建议」任务列表。
 * 规则与后端 TaskMapper.findMyDaySuggestions 一致：
 * 未完成、今日无 task_my_day 记录、due_date != today，且（昨日显式 INCLUDE 或昨日无记录但 due_date == yesterday）。
 */
export function computeMyDaySuggestions(
  tasks: TaskItem[],
  myDayEntries: TaskMyDayEntry[],
  todayStr: string,
): TaskItem[] {
  const yesterdayStr = addDays(todayStr, -1);
  const todayHasEntry = new Set<number>();
  const yesterdayMap = new Map<number, boolean>();

  for (const entry of myDayEntries) {
    if (entry.day === todayStr) {
      todayHasEntry.add(entry.taskId);
    } else if (entry.day === yesterdayStr) {
      yesterdayMap.set(entry.taskId, entry.included);
    }
  }

  return tasks
    .filter((task) => {
      if (task.completedAt !== null) {
        return false;
      }
      if (todayHasEntry.has(task.id)) {
        return false;
      }
      if (task.dueDate === todayStr) {
        return false;
      }
      const prev = yesterdayMap.get(task.id);
      return prev === true || (prev === undefined && task.dueDate === yesterdayStr);
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

/** 常规列表视图默认排序：未完成优先，其次 sortOrder、id。 */
export function sortTasksStandard(tasks: TaskItem[]): TaskItem[] {
  return [...tasks].sort((a, b) => {
    const aDone = a.completedAt !== null ? 1 : 0;
    const bDone = b.completedAt !== null ? 1 : 0;
    if (aDone !== bDone) {
      return aDone - bDone;
    }
    return a.sortOrder - b.sortOrder || a.id - b.id;
  });
}
