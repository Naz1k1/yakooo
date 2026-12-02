/** 任务在看板中的三段状态，与后端 ck_tasks_status 约束一致。 */
export type TaskStatus = 'TODO' | 'DOING' | 'DONE';

/** 清单类型：系统默认清单或用户自定义清单。 */
export type ListKind = 'DEFAULT' | 'CUSTOM';

/** 后端快照返回的清单结构。 */
export interface TaskList {
  id: number;
  name: string;
  kind: ListKind;
  sortOrder: number;
}

/** 后端快照返回的任务结构。 */
export interface TaskItem {
  id: number;
  listId: number;
  title: string;
  notes: string | null;
  important: boolean;
  dueDate: string | null;
  remindAt: string | null;
  completedAt: string | null;
  recurring: boolean;
  status: TaskStatus;
  sortOrder: number;
}

/** 「我的一天」按日历天记录的显式纳入/排除条目。 */
export interface TaskMyDayEntry {
  taskId: number;
  day: string;
  included: boolean;
}

/** 任务拆解的子任务步骤。 */
export interface TaskStep {
  id: number;
  taskId: number;
  title: string;
  sortOrder: number;
  completedAt: string | null;
}

/** GET /api/v1/sync/snapshot 完整响应结构。 */
export interface SnapshotResponse {
  serverId: string;
  lists: TaskList[];
  tasks: TaskItem[];
  myDay: TaskMyDayEntry[];
  steps: TaskStep[];
}

/** 同步协议支持的所有变更动作名。 */
export type SyncAction =
  | 'create-list'
  | 'create-task'
  | 'edit-task'
  | 'complete-task'
  | 'set-status'
  | 'set-sort-order'
  | 'set-important'
  | 'set-due-date'
  | 'my-day'
  | 'delete-task'
  | 'create-step'
  | 'edit-step'
  | 'complete-step'
  | 'delete-step';

/** POST /api/v1/sync/mutations 请求体。 */
export interface MutationRequest {
  serverId: string;
  operationId: string;
  action: SyncAction;
  taskId?: number | null;
  listId?: number | null;
  stepId?: number | null;
  fields: Record<string, unknown>;
}

/** POST /api/v1/sync/mutations 响应结构。 */
export interface MutationResult {
  operationId: string;
  resourceId: number;
}

/** 主界面激活视图标识。 */
export type ViewSelection =
  | { type: 'my-day' }
  | { type: 'important' }
  | { type: 'planned' }
  | { type: 'board' }
  | { type: 'list'; listId: number };

/** 计划视图的五个日期分组。 */
export type PlannedGroupKey = 'OVERDUE' | 'TODAY' | 'TOMORROW' | 'THIS_WEEK' | 'LATER';

/** 连接状态模式。 */
export type ConnectionMode = 'connecting' | 'connected' | 'offline' | 'demo';
