import { Fragment, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import { Calendar, Check, Plus, Repeat, Star } from 'lucide-react';
import { BOARD_COLUMNS } from '../domain/boardDrag';
import { formatDueDateLabel, isOverdue } from '../domain/plannerDates';
import type { TaskItem, TaskList, TaskStatus, TaskStep } from '../types/planner';
import type { CreateTaskPayload } from '../state/usePlannerStore';

interface BoardViewProps {
  lists: TaskList[];
  tasks: TaskItem[];
  stepsByTask: Map<number, TaskStep[]>;
  todayStr: string;
  searchQuery: string;
  selectedTaskId: number | null;
  onSelectTask: (taskId: number) => void;
  onCreateTask: (payload: CreateTaskPayload) => Promise<void>;
  onMoveBoardTask: (
    scopedTasks: TaskItem[],
    draggedTaskId: number,
    targetStatus: TaskStatus,
    insertIndex?: number,
  ) => Promise<void>;
  onToggleImportant: (task: TaskItem) => Promise<void>;
  onToggleComplete: (task: TaskItem) => Promise<void>;
}

export function BoardView({
  lists,
  tasks,
  stepsByTask,
  todayStr,
  searchQuery,
  selectedTaskId,
  onSelectTask,
  onCreateTask,
  onMoveBoardTask,
  onToggleImportant,
  onToggleComplete,
}: BoardViewProps) {
  const [selectedListFilter, setSelectedListFilter] = useState<'ALL' | number>('ALL');
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{ status: TaskStatus; index: number } | null>(null);
  const [todoDraft, setTodoDraft] = useState('');
  const [creating, setCreating] = useState(false);

  const listMap = useMemo(() => new Map(lists.map((l) => [l.id, l.name])), [lists]);
  const defaultListId = useMemo(
    () => lists.find((l) => l.kind === 'DEFAULT')?.id ?? lists[0]?.id ?? 0,
    [lists],
  );

  const scopedTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (selectedListFilter !== 'ALL' && task.listId !== selectedListFilter) {
        return false;
      }
      if (query) {
        const hay = `${task.title} ${task.notes ?? ''}`.toLowerCase();
        if (!hay.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [searchQuery, selectedListFilter, tasks]);

  const columnsMap = useMemo(() => {
    const map = new Map<TaskStatus, TaskItem[]>([
      ['TODO', []],
      ['DOING', []],
      ['DONE', []],
    ]);
    for (const task of scopedTasks) {
      const bucket = map.get(task.status) ?? map.get('TODO')!;
      bucket.push(task);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    }
    return map;
  }, [scopedTasks]);

  const handleDragStart = (e: DragEvent, taskId: number) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(taskId));
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setDropTarget(null);
  };

  const handleColumnDragOver = (e: DragEvent, status: TaskStatus, columnCount: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!dropTarget || dropTarget.status !== status) {
      setDropTarget({ status, index: columnCount });
    }
  };

  const handleCardDragOver = (e: DragEvent, status: TaskStatus, indexInColumn: number) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const isAfter = e.clientY > rect.top + rect.height / 2;
    const nextIndex = isAfter ? indexInColumn + 1 : indexInColumn;
    if (!dropTarget || dropTarget.status !== status || dropTarget.index !== nextIndex) {
      setDropTarget({ status, index: nextIndex });
    }
  };

  const handleDrop = async (e: DragEvent, status: TaskStatus, fallbackIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    const rawId = e.dataTransfer.getData('text/plain');
    const id = draggedTaskId ?? (rawId ? Number(rawId) : null);
    const targetIdx = dropTarget?.status === status ? dropTarget.index : fallbackIndex;
    setDraggedTaskId(null);
    setDropTarget(null);
    if (!id || Number.isNaN(id)) {
      return;
    }
    // 计算剔除被拖拽卡片后的真实插入下标
    const colTasks = columnsMap.get(status) ?? [];
    const currentPos = colTasks.findIndex((t) => t.id === id);
    const adjustedIndex = currentPos !== -1 && targetIdx > currentPos ? targetIdx - 1 : targetIdx;
    await onMoveBoardTask(scopedTasks, id, status, adjustedIndex);
  };

  const handleQuickAddTodo = async (e: FormEvent) => {
    e.preventDefault();
    const title = todoDraft.trim();
    const targetListId = selectedListFilter === 'ALL' ? defaultListId : selectedListFilter;
    if (!title || creating || !targetListId) {
      return;
    }
    setCreating(true);
    try {
      await onCreateTask({ listId: targetListId, title });
      setTodoDraft('');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div className="board-toolbar" role="tablist" aria-label="看板清单筛选">
        <button
          type="button"
          className={`pill-toggle ${selectedListFilter === 'ALL' ? 'is-active' : ''}`}
          onClick={() => setSelectedListFilter('ALL')}
        >
          全部清单 ({tasks.length})
        </button>
        {lists.map((list) => {
          const count = tasks.filter((t) => t.listId === list.id).length;
          return (
            <button
              key={list.id}
              type="button"
              className={`pill-toggle ${selectedListFilter === list.id ? 'is-active' : ''}`}
              onClick={() => setSelectedListFilter(list.id)}
            >
              {list.name} ({count})
            </button>
          );
        })}
      </div>

      <div className="board-columns">
        {BOARD_COLUMNS.map((column) => {
          const columnTasks = columnsMap.get(column.status) ?? [];
          const isTargetCol = dropTarget?.status === column.status;

          return (
            <section
              key={column.status}
              className={`board-column ${isTargetCol ? 'is-drop-target' : ''}`}
              aria-label={`${column.label} 列`}
              onDragOver={(e) => handleColumnDragOver(e, column.status, columnTasks.length)}
              onDrop={(e) => void handleDrop(e, column.status, columnTasks.length)}
            >
              <header className="board-column-header">
                <div className="board-col-title-wrap">
                  <span className={`col-dot ${column.status}`} />
                  <span className="board-col-title">{column.label}</span>
                  <span className="nav-count">{columnTasks.length}</span>
                </div>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  {column.subtitle}
                </span>
              </header>

              <div className="board-col-cards">
                {columnTasks.map((task, idx) => {
                  const steps = stepsByTask.get(task.id) ?? [];
                  const doneSteps = steps.filter((s) => s.completedAt !== null).length;
                  const overdue = isOverdue(task, todayStr);
                  const completed = task.completedAt !== null;
                  const showLineBefore = isTargetCol && dropTarget?.index === idx;

                  return (
                    <Fragment key={task.id}>
                      {showLineBefore && <div className="board-drop-line" />}
                      <article
                        draggable
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => handleCardDragOver(e, column.status, idx)}
                        onClick={() => onSelectTask(task.id)}
                        className={`board-card ${selectedTaskId === task.id ? 'is-selected' : ''} ${draggedTaskId === task.id ? 'is-dragging' : ''}`}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                          <button
                            type="button"
                            className={`check-ring ${completed ? 'is-checked' : ''}`}
                            aria-label={completed ? `取消完成 ${task.title}` : `完成 ${task.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onToggleComplete(task);
                            }}
                          >
                            {completed && <Check size={12} strokeWidth={2.8} />}
                          </button>

                          <div
                            className="task-card-title"
                            style={{
                              flex: 1,
                              textDecoration: completed ? 'line-through' : 'none',
                              color: completed ? 'var(--text-muted)' : 'var(--text-primary)',
                            }}
                          >
                            {task.title}
                          </div>

                          <button
                            type="button"
                            className={`star-btn ${task.important ? 'is-starred' : ''}`}
                            aria-label={task.important ? '取消重要' : '标为重要'}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onToggleImportant(task);
                            }}
                          >
                            <Star size={15} fill={task.important ? 'currentColor' : 'none'} />
                          </button>
                        </div>

                        <div className="task-card-meta">
                          {selectedListFilter === 'ALL' && (
                            <span className="meta-pill">{listMap.get(task.listId) ?? '任务'}</span>
                          )}
                          {task.dueDate && (
                            <span className={`meta-pill ${overdue ? 'is-overdue' : ''}`}>
                              <Calendar size={11} />
                              {formatDueDateLabel(task.dueDate, todayStr)}
                            </span>
                          )}
                          {steps.length > 0 && (
                            <span className="meta-pill">
                              ✓ {doneSteps}/{steps.length}
                            </span>
                          )}
                          {task.recurring && (
                            <span className="meta-pill">
                              <Repeat size={11} />
                            </span>
                          )}
                        </div>
                      </article>
                    </Fragment>
                  );
                })}

                {isTargetCol && dropTarget && dropTarget.index >= columnTasks.length && (
                  <div className="board-drop-line" />
                )}

                {columnTasks.length === 0 && !isTargetCol && (
                  <div
                    style={{
                      padding: '18px 10px',
                      textAlign: 'center',
                      fontSize: '0.8rem',
                      color: 'var(--text-muted)',
                      border: '1px dashed var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    拖拽任务卡到此列
                  </div>
                )}
              </div>

              {column.status === 'TODO' && (
                <form className="board-quick-add" onSubmit={handleQuickAddTodo}>
                  <input
                    type="text"
                    placeholder="快速新增待办…"
                    maxLength={255}
                    value={todoDraft}
                    onChange={(e) => setTodoDraft(e.target.value)}
                    aria-label="看板快速新增待办"
                  />
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={!todoDraft.trim() || creating || !defaultListId}
                    aria-label="提交新待办"
                  >
                    <Plus size={15} />
                  </button>
                </form>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
