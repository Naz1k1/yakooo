import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Sparkles } from 'lucide-react';
import {
  DEFAULT_ZONE_ID,
  PLANNED_GROUP_LABELS,
  PLANNED_GROUP_ORDER,
  getScheduledDay,
  resolvePlannedGroup,
  sortTasksStandard,
} from '../domain/plannerDates';
import type { PlannedGroupKey, TaskItem, TaskList, TaskStep, ViewSelection } from '../types/planner';
import type { CreateTaskPayload } from '../state/usePlannerStore';
import { QuickAddBar } from './QuickAddBar';
import { TaskRow } from './TaskRow';

interface TaskListWorkspaceProps {
  selection: Exclude<ViewSelection, { type: 'board' }>;
  lists: TaskList[];
  tasks: TaskItem[];
  stepsByTask: Map<number, TaskStep[]>;
  myDayIds: Set<number>;
  myDaySuggestions: TaskItem[];
  todayStr: string;
  searchQuery: string;
  showCompleted: boolean;
  selectedTaskId: number | null;
  onSelectTask: (taskId: number) => void;
  onCreateTask: (payload: CreateTaskPayload) => Promise<void>;
  onToggleComplete: (task: TaskItem) => Promise<void>;
  onToggleImportant: (task: TaskItem) => Promise<void>;
  onAddSuggestionToMyDay: (taskId: number) => Promise<void>;
}

export function TaskListWorkspace({
  selection,
  lists,
  tasks,
  stepsByTask,
  myDayIds,
  myDaySuggestions,
  todayStr,
  searchQuery,
  showCompleted,
  selectedTaskId,
  onSelectTask,
  onCreateTask,
  onToggleComplete,
  onToggleImportant,
  onAddSuggestionToMyDay,
}: TaskListWorkspaceProps) {
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const [completedOpen, setCompletedOpen] = useState(true);

  const listMap = useMemo(() => new Map(lists.map((l) => [l.id, l.name])), [lists]);
  const defaultListId = useMemo(
    () => lists.find((l) => l.kind === 'DEFAULT')?.id ?? lists[0]?.id ?? 0,
    [lists],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const viewTasks = useMemo(() => {
    const filtered = tasks.filter((task) => {
      if (normalizedQuery) {
        const hay = `${task.title} ${task.notes ?? ''}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) {
          return false;
        }
      }
      switch (selection.type) {
        case 'my-day':
          return myDayIds.has(task.id);
        case 'important':
          return task.important;
        case 'planned':
          return task.completedAt === null && (task.dueDate !== null || task.remindAt !== null);
        case 'list':
          return task.listId === selection.listId;
      }
    });
    return sortTasksStandard(filtered);
  }, [myDayIds, normalizedQuery, selection, tasks]);

  const activeTasks = useMemo(() => viewTasks.filter((t) => t.completedAt === null), [viewTasks]);
  const completedTasks = useMemo(() => viewTasks.filter((t) => t.completedAt !== null), [viewTasks]);

  const plannedGroups = useMemo(() => {
    const map = new Map<PlannedGroupKey, TaskItem[]>();
    for (const key of PLANNED_GROUP_ORDER) {
      map.set(key, []);
    }
    for (const task of activeTasks) {
      const scheduled = getScheduledDay(task, DEFAULT_ZONE_ID);
      const groupKey = resolvePlannedGroup(scheduled, todayStr);
      map.get(groupKey)!.push(task);
    }
    for (const [key, list] of map.entries()) {
      list.sort((a, b) => {
        const dayA = getScheduledDay(a, DEFAULT_ZONE_ID) ?? '9999-99-99';
        const dayB = getScheduledDay(b, DEFAULT_ZONE_ID) ?? '9999-99-99';
        return dayA.localeCompare(dayB) || a.sortOrder - b.sortOrder || a.id - b.id;
      });
      if (list.length === 0) {
        map.delete(key);
      }
    }
    return map;
  }, [activeTasks, todayStr]);

  const showListBadge = selection.type !== 'list';

  return (
    <div>
      <QuickAddBar
        key={`${selection.type}-${selection.type === 'list' ? selection.listId : ''}`}
        lists={lists}
        defaultListId={defaultListId}
        lockListId={selection.type === 'list' ? selection.listId : undefined}
        defaultImportant={selection.type === 'important'}
        defaultInMyDay={selection.type === 'my-day'}
        defaultDueDate={selection.type === 'planned' ? todayStr : null}
        todayStr={todayStr}
        placeholder={
          selection.type === 'my-day'
            ? '添加今天要专注的任务…'
            : selection.type === 'important'
              ? '添加重要任务…'
              : selection.type === 'planned'
                ? '添加带计划日期的任务…'
                : '添加任务到当前清单…'
        }
        onCreate={onCreateTask}
      />

      {selection.type === 'my-day' && myDaySuggestions.length > 0 && (
        <section className="suggestions-box" aria-label="昨日未完成建议">
          <button
            type="button"
            className="suggestions-header"
            onClick={() => setSuggestionsOpen((v) => !v)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <Sparkles size={15} />
              昨日建议 · {myDaySuggestions.length} 项待延续
            </span>
            {suggestionsOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          {suggestionsOpen && (
            <div className="suggestions-list">
              {myDaySuggestions.map((item) => (
                <div key={item.id} className="suggestion-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500 }}>{item.title}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      来自「{listMap.get(item.listId) ?? '任务'}」
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void onAddSuggestionToMyDay(item.id)}
                  >
                    <Plus size={14} />
                    加入今日
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {selection.type === 'planned' ? (
        plannedGroups.size === 0 ? (
          <div className="empty-state">
            <h3>暂无计划日程</h3>
            <p>为任务设置到期日或提醒时间后，这里会按「逾期 / 今天 / 明天 / 本周 / 以后」自动编排。</p>
          </div>
        ) : (
          Array.from(plannedGroups.entries()).map(([groupKey, groupTasks]) => (
            <section key={groupKey} className="task-group-section">
              <h2 className={`group-heading ${groupKey === 'OVERDUE' ? 'is-overdue' : ''}`}>
                <span>{PLANNED_GROUP_LABELS[groupKey]}</span>
                <span className="nav-count">{groupTasks.length}</span>
              </h2>
              <div className="task-list">
                {groupTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    listName={listMap.get(task.listId)}
                    steps={stepsByTask.get(task.id) ?? []}
                    inMyDay={myDayIds.has(task.id)}
                    todayStr={todayStr}
                    selected={selectedTaskId === task.id}
                    showListBadge={showListBadge}
                    onSelect={() => onSelectTask(task.id)}
                    onToggleComplete={() => void onToggleComplete(task)}
                    onToggleImportant={() => void onToggleImportant(task)}
                  />
                ))}
              </div>
            </section>
          ))
        )
      ) : (
        <>
          {activeTasks.length === 0 && (!showCompleted || completedTasks.length === 0) ? (
            <div className="empty-state">
              <h3>{normalizedQuery ? '没有匹配的任务' : '这里清爽无杂念'}</h3>
              <p>
                {normalizedQuery
                  ? '试试换个关键词，或清空搜索框。'
                  : '在上方输入标题即可快速记下一条待办。'}
              </p>
            </div>
          ) : (
            <div className="task-list">
              {activeTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  listName={listMap.get(task.listId)}
                  steps={stepsByTask.get(task.id) ?? []}
                  inMyDay={myDayIds.has(task.id)}
                  todayStr={todayStr}
                  selected={selectedTaskId === task.id}
                  showListBadge={showListBadge}
                  onSelect={() => onSelectTask(task.id)}
                  onToggleComplete={() => void onToggleComplete(task)}
                  onToggleImportant={() => void onToggleImportant(task)}
                />
              ))}
            </div>
          )}

          {showCompleted && completedTasks.length > 0 && (
            <section className="task-group-section" style={{ marginTop: 22 }}>
              <button
                type="button"
                className="group-heading"
                onClick={() => setCompletedOpen((v) => !v)}
              >
                {completedOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <span>已完成</span>
                <span className="nav-count">{completedTasks.length}</span>
              </button>
              {completedOpen && (
                <div className="task-list">
                  {completedTasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      listName={listMap.get(task.listId)}
                      steps={stepsByTask.get(task.id) ?? []}
                      inMyDay={myDayIds.has(task.id)}
                      todayStr={todayStr}
                      selected={selectedTaskId === task.id}
                      showListBadge={showListBadge}
                      onSelect={() => onSelectTask(task.id)}
                      onToggleComplete={() => void onToggleComplete(task)}
                      onToggleImportant={() => void onToggleImportant(task)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
