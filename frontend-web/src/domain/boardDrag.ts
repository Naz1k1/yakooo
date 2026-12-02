import type { TaskItem, TaskStatus } from '../types/planner';

export interface SortOrderChange {
  taskId: number;
  sortOrder: number;
}

export interface BoardDropPlan {
  targetStatus: TaskStatus;
  changedStatus: boolean;
  /** 目标列需要更新的 sortOrder 集合（仅包含序号确实变化的任务）。 */
  sortOrderChanges: SortOrderChange[];
  /** 合并后的整列最终 sortOrder，供本地乐观状态更新使用。 */
  nextColumnOrder: SortOrderChange[];
}

export const BOARD_COLUMNS: Array<{
  status: TaskStatus;
  label: string;
  subtitle: string;
}> = [
  { status: 'TODO', label: '待办', subtitle: '等待开始的事项' },
  { status: 'DOING', label: '进行中', subtitle: '正在专注推进' },
  { status: 'DONE', label: '已完成', subtitle: '已交付与归档' },
];

/**
 * 计算看板拖拽落点后的状态变更与目标列重排序号。
 * 保持与 Android 端 BoardDrag.resolveDropPlacement 相同的编号语义：
 * 目标列卡片按 [0, 1, 2, ...] 连续编号，避免 sort_order 冲突。
 */
export function computeBoardDrop(
  allTasks: TaskItem[],
  draggedTaskId: number,
  targetStatus: TaskStatus,
  insertIndex?: number,
): BoardDropPlan | null {
  const dragged = allTasks.find((t) => t.id === draggedTaskId);
  if (!dragged) {
    return null;
  }

  const changedStatus = dragged.status !== targetStatus;
  const targetColumnTasks = allTasks
    .filter((t) => t.status === targetStatus && t.id !== draggedTaskId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const boundedIndex =
    insertIndex === undefined
      ? targetColumnTasks.length
      : Math.max(0, Math.min(insertIndex, targetColumnTasks.length));

  const reordered = [...targetColumnTasks];
  reordered.splice(boundedIndex, 0, dragged);

  const nextColumnOrder: SortOrderChange[] = reordered.map((task, idx) => ({
    taskId: task.id,
    sortOrder: idx,
  }));

  const sortOrderChanges = nextColumnOrder.filter((entry) => {
    const prev = allTasks.find((t) => t.id === entry.taskId);
    return prev ? prev.sortOrder !== entry.sortOrder : false;
  });

  return {
    targetStatus,
    changedStatus,
    sortOrderChanges,
    nextColumnOrder,
  };
}
