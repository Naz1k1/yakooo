import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  createOperationId,
  fetchSnapshot,
  getSavedBackendUrl,
  saveBackendUrl,
  sendMutation,
} from '../api/syncClient';
import { createDemoSnapshot } from '../data/demoSnapshot';
import { computeBoardDrop } from '../domain/boardDrag';
import { DEFAULT_ZONE_ID, getTodayString } from '../domain/plannerDates';
import type {
  ConnectionMode,
  MutationRequest,
  SnapshotResponse,
  SyncAction,
  TaskItem,
  TaskStatus,
  TaskStep,
} from '../types/planner';

export interface ToastMessage {
  id: number;
  kind: 'info' | 'error' | 'success';
  text: string;
}

export interface CreateTaskPayload {
  listId: number;
  title: string;
  notes?: string | null;
  dueDate?: string | null;
  important?: boolean;
  inMyDay?: boolean;
}

export interface EditTaskPayload {
  listId?: number;
  title?: string;
  notes?: string | null;
  dueDate?: string | null;
  important?: boolean;
}

const EMPTY_SNAPSHOT: SnapshotResponse = {
  serverId: '',
  lists: [],
  tasks: [],
  myDay: [],
  steps: [],
};

/**
 * Yakooo Web 核心状态与同步 Hook。
 * 支持真实后端（/api/v1/sync/snapshot + /mutations）及断网时的演示体验模式。
 */
export function usePlannerStore() {
  const [snapshot, setSnapshot] = useState<SnapshotResponse>(EMPTY_SNAPSHOT);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('connecting');
  const [backendUrl, setBackendUrl] = useState<string>(() => getSavedBackendUrl());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [syncingCount, setSyncingCount] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toastSeqRef = useRef(1);
  const demoIdSeqRef = useRef(5000);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const pushToast = useCallback((text: string, kind: ToastMessage['kind'] = 'info') => {
    const id = toastSeqRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refresh = useCallback(
    async (targetUrl = backendUrl, silent = false) => {
      if (!silent) {
        setConnectionMode((prev) => (prev === 'connected' ? 'connected' : 'connecting'));
      }
      try {
        const data = await fetchSnapshot(targetUrl);
        setSnapshot(data);
        setConnectionMode('connected');
        setErrorMessage(null);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : '无法连接到 Yakooo 后端服务（请确认 8080 端口已启动）';
        setConnectionMode('offline');
        setErrorMessage(msg);
        return false;
      }
    },
    [backendUrl],
  );

  useEffect(() => {
    void refresh(backendUrl);
  }, [backendUrl, refresh]);

  const enterDemoMode = useCallback(() => {
    setSnapshot(createDemoSnapshot());
    setConnectionMode('demo');
    setErrorMessage(null);
    pushToast('已载入示例数据，当前变更仅保存在本地浏览器内存中。', 'info');
  }, [pushToast]);

  const updateBackendUrl = useCallback(
    async (nextUrl: string) => {
      const normalized = saveBackendUrl(nextUrl);
      setBackendUrl(normalized);
      await refresh(normalized);
    },
    [refresh],
  );

  /** 向后端发送一组有序变更，并在结束后拉取最新快照保持一致性。 */
  const commitRemoteMutations = useCallback(
    async (
      builders: Array<() => Omit<MutationRequest, 'serverId' | 'operationId'>>,
      optimisticUpdater?: (prev: SnapshotResponse) => SnapshotResponse,
    ) => {
      const previous = snapshotRef.current;
      if (optimisticUpdater) {
        setSnapshot(optimisticUpdater);
      }

      if (connectionMode === 'demo') {
        return;
      }

      if (connectionMode !== 'connected' || !previous.serverId) {
        setSnapshot(previous);
        pushToast('当前未连接后端服务，请先重连或切换示例模式。', 'error');
        return;
      }

      setSyncingCount((c) => c + 1);
      try {
        for (const build of builders) {
          const payload = build();
          const res = await sendMutation(
            {
              serverId: previous.serverId,
              operationId: createOperationId(),
              ...payload,
            },
            backendUrl,
          );
          // 对 create-task 后的同批次 my-day 操作替换真实 taskId
          if (payload.action === 'create-task') {
            createdTaskIdHolder.id = res.resourceId;
          }
        }
        const latest = await fetchSnapshot(backendUrl);
        setSnapshot(latest);
        setErrorMessage(null);
      } catch (err) {
        setSnapshot(previous);
        if (err instanceof ApiError && err.status === 409) {
          pushToast('检测到服务端数据标识变更，已重新同步最新快照。', 'error');
          await refresh(backendUrl, true);
          return;
        }
        const msg = err instanceof Error ? err.message : '同步操作失败，请稍后重试。';
        pushToast(msg, 'error');
      } finally {
        createdTaskIdHolder.id = null;
        setSyncingCount((c) => Math.max(0, c - 1));
      }
    },
    [backendUrl, connectionMode, pushToast, refresh],
  );

  // 用于在同一同步批次内串联 create-task 返回的新 ID 与紧随其后的 my-day 动作
  const createdTaskIdHolder = useRef<{ id: number | null }>({ id: null }).current;

  const createList = useCallback(
    async (rawName: string) => {
      const name = rawName.trim();
      if (!name) {
        return;
      }
      const tempId = ++demoIdSeqRef.current;
      await commitRemoteMutations(
        [
          () => ({
            action: 'create-list' as SyncAction,
            fields: { name },
          }),
        ],
        (prev) => ({
          ...prev,
          lists: [
            ...prev.lists,
            {
              id: tempId,
              name,
              kind: 'CUSTOM',
              sortOrder: prev.lists.length,
            },
          ],
        }),
      );
    },
    [commitRemoteMutations],
  );

  const createTask = useCallback(
    async (payload: CreateTaskPayload) => {
      const title = payload.title.trim();
      if (!title) {
        return;
      }
      const notes = payload.notes?.trim() ? payload.notes.trim() : null;
      const dueDate = payload.dueDate || null;
      const important = Boolean(payload.important);
      const todayStr = getTodayString(DEFAULT_ZONE_ID);
      const tempId = ++demoIdSeqRef.current;

      const builders: Array<() => Omit<MutationRequest, 'serverId' | 'operationId'>> = [
        () => ({
          action: 'create-task',
          listId: payload.listId,
          fields: {
            title,
            notes,
            dueDate,
            important,
          },
        }),
      ];

      if (payload.inMyDay) {
        builders.push(() => ({
          action: 'my-day',
          taskId: createdTaskIdHolder.id ?? tempId,
          fields: {
            day: todayStr,
            included: true,
          },
        }));
      }

      await commitRemoteMutations(builders, (prev) => ({
        ...prev,
        tasks: [
          ...prev.tasks,
          {
            id: tempId,
            listId: payload.listId,
            title,
            notes,
            important,
            dueDate,
            remindAt: null,
            completedAt: null,
            recurring: false,
            status: 'TODO',
            sortOrder: prev.tasks.filter((t) => t.listId === payload.listId).length,
          },
        ],
        myDay: payload.inMyDay
          ? [...prev.myDay, { taskId: tempId, day: todayStr, included: true }]
          : prev.myDay,
      }));
    },
    [commitRemoteMutations, createdTaskIdHolder],
  );

  const editTask = useCallback(
    async (task: TaskItem, patch: EditTaskPayload) => {
      const fields: Record<string, unknown> = {};
      if (patch.title !== undefined && patch.title !== task.title) {
        const trimmed = patch.title.trim();
        if (!trimmed) {
          pushToast('任务标题不能为空', 'error');
          return;
        }
        fields.title = trimmed;
      }
      if (patch.notes !== undefined && patch.notes !== task.notes) {
        fields.notes = patch.notes && patch.notes.trim() ? patch.notes.trim() : null;
      }
      if (patch.dueDate !== undefined && patch.dueDate !== task.dueDate) {
        if (task.recurring && !patch.dueDate) {
          pushToast('重复任务必须保留到期日', 'error');
          return;
        }
        fields.dueDate = patch.dueDate || null;
      }
      if (patch.important !== undefined && patch.important !== task.important) {
        fields.important = patch.important;
      }
      const movedListId = patch.listId !== undefined && patch.listId !== task.listId ? patch.listId : undefined;
      if (!movedListId && Object.keys(fields).length === 0) {
        return;
      }

      await commitRemoteMutations(
        [
          () => ({
            action: 'edit-task',
            taskId: task.id,
            ...(movedListId ? { listId: movedListId } : {}),
            fields,
          }),
        ],
        (prev) => ({
          ...prev,
          tasks: prev.tasks.map((item) =>
            item.id === task.id
              ? {
                  ...item,
                  listId: movedListId ?? item.listId,
                  title: (fields.title as string | undefined) ?? item.title,
                  notes: fields.notes !== undefined ? (fields.notes as string | null) : item.notes,
                  dueDate: fields.dueDate !== undefined ? (fields.dueDate as string | null) : item.dueDate,
                  important: (fields.important as boolean | undefined) ?? item.important,
                }
              : item,
          ),
        }),
      );
    },
    [commitRemoteMutations, pushToast],
  );

  const toggleTaskCompleted = useCallback(
    async (task: TaskItem) => {
      const nextCompleted = task.completedAt === null;
      const completedAt = nextCompleted ? new Date().toISOString() : null;
      const nextStatus: TaskStatus = nextCompleted
        ? 'DONE'
        : task.status === 'DONE'
          ? 'TODO'
          : task.status;

      await commitRemoteMutations(
        [
          () => ({
            action: 'complete-task',
            taskId: task.id,
            fields: {
              completed: nextCompleted,
              completedAt,
            },
          }),
        ],
        (prev) => ({
          ...prev,
          tasks: prev.tasks.map((item) =>
            item.id === task.id ? { ...item, completedAt, status: nextStatus } : item,
          ),
        }),
      );
    },
    [commitRemoteMutations],
  );

  const setTaskStatus = useCallback(
    async (task: TaskItem, status: TaskStatus) => {
      const completedAt = status === 'DONE' ? new Date().toISOString() : null;
      await commitRemoteMutations(
        [
          () => ({
            action: 'set-status',
            taskId: task.id,
            fields: status === 'DONE' ? { status, completedAt } : { status },
          }),
        ],
        (prev) => ({
          ...prev,
          tasks: prev.tasks.map((item) =>
            item.id === task.id ? { ...item, status, completedAt } : item,
          ),
        }),
      );
    },
    [commitRemoteMutations],
  );

  const moveBoardTask = useCallback(
    async (scopedTasks: TaskItem[], draggedTaskId: number, targetStatus: TaskStatus, insertIndex?: number) => {
      const plan = computeBoardDrop(scopedTasks, draggedTaskId, targetStatus, insertIndex);
      if (!plan) {
        return;
      }
      if (!plan.changedStatus && plan.sortOrderChanges.length === 0) {
        return;
      }

      const completedAt = targetStatus === 'DONE' ? new Date().toISOString() : null;
      const builders: Array<() => Omit<MutationRequest, 'serverId' | 'operationId'>> = [];
      if (plan.changedStatus) {
        builders.push(() => ({
          action: 'set-status',
          taskId: draggedTaskId,
          fields: targetStatus === 'DONE' ? { status: targetStatus, completedAt } : { status: targetStatus },
        }));
      }
      for (const change of plan.sortOrderChanges) {
        builders.push(() => ({
          action: 'set-sort-order',
          taskId: change.taskId,
          fields: { sortOrder: change.sortOrder },
        }));
      }

      const orderMap = new Map(plan.nextColumnOrder.map((c) => [c.taskId, c.sortOrder]));

      await commitRemoteMutations(builders, (prev) => ({
        ...prev,
        tasks: prev.tasks.map((item) => {
          const nextOrder = orderMap.get(item.id);
          if (item.id === draggedTaskId) {
            return {
              ...item,
              status: targetStatus,
              completedAt: plan.changedStatus ? completedAt : item.completedAt,
              sortOrder: nextOrder ?? item.sortOrder,
            };
          }
          if (nextOrder !== undefined) {
            return { ...item, sortOrder: nextOrder };
          }
          return item;
        }),
      }));
    },
    [commitRemoteMutations],
  );

  const toggleImportant = useCallback(
    async (task: TaskItem) => {
      const important = !task.important;
      await commitRemoteMutations(
        [
          () => ({
            action: 'set-important',
            taskId: task.id,
            fields: { important },
          }),
        ],
        (prev) => ({
          ...prev,
          tasks: prev.tasks.map((item) => (item.id === task.id ? { ...item, important } : item)),
        }),
      );
    },
    [commitRemoteMutations],
  );

  const setDueDate = useCallback(
    async (task: TaskItem, dueDate: string | null) => {
      if (task.recurring && !dueDate) {
        pushToast('重复任务必须保留到期日', 'error');
        return;
      }
      await commitRemoteMutations(
        [
          () => ({
            action: 'set-due-date',
            taskId: task.id,
            fields: { dueDate },
          }),
        ],
        (prev) => ({
          ...prev,
          tasks: prev.tasks.map((item) => (item.id === task.id ? { ...item, dueDate } : item)),
        }),
      );
    },
    [commitRemoteMutations, pushToast],
  );

  const setMyDay = useCallback(
    async (taskId: number, included: boolean, day = getTodayString(DEFAULT_ZONE_ID)) => {
      await commitRemoteMutations(
        [
          () => ({
            action: 'my-day',
            taskId,
            fields: { day, included },
          }),
        ],
        (prev) => {
          const filtered = prev.myDay.filter((entry) => !(entry.taskId === taskId && entry.day === day));
          return {
            ...prev,
            myDay: [...filtered, { taskId, day, included }],
          };
        },
      );
    },
    [commitRemoteMutations],
  );

  const deleteTask = useCallback(
    async (taskId: number) => {
      await commitRemoteMutations(
        [
          () => ({
            action: 'delete-task',
            taskId,
            fields: {},
          }),
        ],
        (prev) => ({
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== taskId),
          steps: prev.steps.filter((s) => s.taskId !== taskId),
          myDay: prev.myDay.filter((m) => m.taskId !== taskId),
        }),
      );
    },
    [commitRemoteMutations],
  );

  const createStep = useCallback(
    async (taskId: number, rawTitle: string) => {
      const title = rawTitle.trim();
      if (!title) {
        return;
      }
      const tempId = ++demoIdSeqRef.current;
      await commitRemoteMutations(
        [
          () => ({
            action: 'create-step',
            taskId,
            fields: { title },
          }),
        ],
        (prev) => {
          const maxOrder = prev.steps
            .filter((s) => s.taskId === taskId)
            .reduce((max, s) => Math.max(max, s.sortOrder), 0);
          const nextStep: TaskStep = {
            id: tempId,
            taskId,
            title,
            sortOrder: maxOrder + 1,
            completedAt: null,
          };
          return {
            ...prev,
            steps: [...prev.steps, nextStep],
          };
        },
      );
    },
    [commitRemoteMutations],
  );

  const editStep = useCallback(
    async (step: TaskStep, rawTitle: string) => {
      const title = rawTitle.trim();
      if (!title || title === step.title) {
        return;
      }
      await commitRemoteMutations(
        [
          () => ({
            action: 'edit-step',
            taskId: step.taskId,
            stepId: step.id,
            fields: { title },
          }),
        ],
        (prev) => ({
          ...prev,
          steps: prev.steps.map((s) => (s.id === step.id ? { ...s, title } : s)),
        }),
      );
    },
    [commitRemoteMutations],
  );

  const toggleStepCompleted = useCallback(
    async (step: TaskStep) => {
      const completed = step.completedAt === null;
      const completedAt = completed ? new Date().toISOString() : null;
      await commitRemoteMutations(
        [
          () => ({
            action: 'complete-step',
            taskId: step.taskId,
            stepId: step.id,
            fields: { completed, completedAt },
          }),
        ],
        (prev) => ({
          ...prev,
          steps: prev.steps.map((s) => (s.id === step.id ? { ...s, completedAt } : s)),
        }),
      );
    },
    [commitRemoteMutations],
  );

  const deleteStep = useCallback(
    async (step: TaskStep) => {
      await commitRemoteMutations(
        [
          () => ({
            action: 'delete-step',
            taskId: step.taskId,
            stepId: step.id,
            fields: {},
          }),
        ],
        (prev) => ({
          ...prev,
          steps: prev.steps.filter((s) => s.id !== step.id),
        }),
      );
    },
    [commitRemoteMutations],
  );

  return {
    snapshot,
    connectionMode,
    backendUrl,
    errorMessage,
    isSyncing: syncingCount > 0,
    toasts,
    pushToast,
    dismissToast,
    refresh,
    enterDemoMode,
    updateBackendUrl,
    createList,
    createTask,
    editTask,
    toggleTaskCompleted,
    setTaskStatus,
    moveBoardTask,
    toggleImportant,
    setDueDate,
    setMyDay,
    deleteTask,
    createStep,
    editStep,
    toggleStepCompleted,
    deleteStep,
  };
}
