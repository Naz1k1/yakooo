import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ZONE_ID,
  computeMyDaySuggestions,
  computeMyDayTaskIds,
  formatDueDateLabel,
  getDayStartUtcMs,
  resolvePlannedGroup,
} from '../plannerDates';
import type { TaskItem, TaskMyDayEntry } from '../../types/planner';

function makeTask(overrides: Partial<TaskItem> & { id: number }): TaskItem {
  return {
    listId: 1,
    title: `任务 ${overrides.id}`,
    notes: null,
    important: false,
    dueDate: null,
    remindAt: null,
    completedAt: null,
    recurring: false,
    status: 'TODO',
    sortOrder: 0,
    ...overrides,
  };
}

describe('plannerDates', () => {
  it('正确计算 Asia/Shanghai 零点 UTC 时间戳', () => {
    // 2026-12-02 00:00:00 +08:00 == 2026-12-01 16:00:00Z
    expect(getDayStartUtcMs('2026-12-02', DEFAULT_ZONE_ID)).toBe(Date.parse('2026-12-01T16:00:00Z'));
  });

  it('按与后端一致的规则计算「我的一天」任务集合', () => {
    const today = '2026-12-02';
    const tasks: TaskItem[] = [
      makeTask({ id: 1, dueDate: today }), // 今日到期未完成 -> 纳入
      makeTask({ id: 2, dueDate: today, completedAt: '2026-12-02T01:00:00Z' }), // 今日零点后完成 -> 纳入
      makeTask({ id: 3, dueDate: today, completedAt: '2026-12-01T15:59:59Z' }), // 昨日完成 -> 不纳入
      makeTask({ id: 4, dueDate: today }), // 被显式 EXCLUDE -> 不纳入
      makeTask({ id: 5, dueDate: '2026-12-10' }), // 被显式 INCLUDE -> 纳入
    ];
    const entries: TaskMyDayEntry[] = [
      { taskId: 4, day: today, included: false },
      { taskId: 5, day: today, included: true },
    ];

    const ids = computeMyDayTaskIds(tasks, entries, today, DEFAULT_ZONE_ID);
    expect([...ids].sort((a, b) => a - b)).toEqual([1, 2, 5]);
  });

  it('按昨日未完成规则计算「昨日建议」', () => {
    const today = '2026-12-02';
    const yesterday = '2026-12-01';
    const tasks: TaskItem[] = [
      makeTask({ id: 1, dueDate: yesterday }), // 昨日到期未完成 -> 建议
      makeTask({ id: 2, dueDate: '2026-12-05' }), // 昨日显式 INCLUDE -> 建议
      makeTask({ id: 3, dueDate: yesterday, completedAt: '2026-12-01T10:00:00Z' }), // 已完成 -> 不建议
      makeTask({ id: 4, dueDate: yesterday }), // 今日已被排除 -> 不建议
    ];
    const entries: TaskMyDayEntry[] = [
      { taskId: 2, day: yesterday, included: true },
      { taskId: 4, day: today, included: false },
    ];

    const suggestions = computeMyDaySuggestions(tasks, entries, today);
    expect(suggestions.map((t) => t.id)).toEqual([1, 2]);
  });

  it('正确划分计划视图日期分组与到期日标签', () => {
    const today = '2026-12-02'; // 2026-12-02 为星期三，下周一为 2026-12-07
    expect(resolvePlannedGroup('2026-12-01', today)).toBe('OVERDUE');
    expect(resolvePlannedGroup('2026-12-02', today)).toBe('TODAY');
    expect(resolvePlannedGroup('2026-12-03', today)).toBe('TOMORROW');
    expect(resolvePlannedGroup('2026-12-06', today)).toBe('THIS_WEEK');
    expect(resolvePlannedGroup('2026-12-07', today)).toBe('LATER');

    expect(formatDueDateLabel('2026-12-02', today)).toBe('今天');
    expect(formatDueDateLabel('2026-12-03', today)).toBe('明天');
    expect(formatDueDateLabel('2026-12-20', today)).toBe('12月20日');
    expect(formatDueDateLabel('2027-01-05', today)).toBe('2027年1月5日');
  });
});
