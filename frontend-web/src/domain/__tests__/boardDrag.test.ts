import { describe, expect, it } from 'vitest';
import { computeBoardDrop } from '../boardDrag';
import type { TaskItem } from '../../types/planner';

function makeTask(id: number, status: TaskItem['status'], sortOrder: number): TaskItem {
  return {
    id,
    listId: 1,
    title: `T${id}`,
    notes: null,
    important: false,
    dueDate: null,
    remindAt: null,
    completedAt: status === 'DONE' ? '2026-12-02T00:00:00Z' : null,
    recurring: false,
    status,
    sortOrder,
  };
}

describe('computeBoardDrop', () => {
  it('跨列拖拽并插入指定位置时同时标记状态变更与目标列重排', () => {
    const tasks = [
      makeTask(1, 'TODO', 0),
      makeTask(2, 'DOING', 0),
      makeTask(3, 'DOING', 1),
    ];

    const plan = computeBoardDrop(tasks, 1, 'DOING', 1);
    expect(plan).not.toBeNull();
    expect(plan!.changedStatus).toBe(true);
    expect(plan!.targetStatus).toBe('DOING');
    expect(plan!.nextColumnOrder).toEqual([
      { taskId: 2, sortOrder: 0 },
      { taskId: 1, sortOrder: 1 },
      { taskId: 3, sortOrder: 2 },
    ]);
    expect(plan!.sortOrderChanges).toEqual([
      { taskId: 1, sortOrder: 1 },
      { taskId: 3, sortOrder: 2 },
    ]);
  });

  it('同列内向前调整顺序时只更新变化的 sortOrder', () => {
    const tasks = [
      makeTask(10, 'TODO', 0),
      makeTask(11, 'TODO', 1),
      makeTask(12, 'TODO', 2),
    ];

    const plan = computeBoardDrop(tasks, 12, 'TODO', 0);
    expect(plan!.changedStatus).toBe(false);
    expect(plan!.nextColumnOrder).toEqual([
      { taskId: 12, sortOrder: 0 },
      { taskId: 10, sortOrder: 1 },
      { taskId: 11, sortOrder: 2 },
    ]);
    expect(plan!.sortOrderChanges).toHaveLength(3);
  });
});
