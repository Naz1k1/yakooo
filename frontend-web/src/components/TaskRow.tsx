import { Calendar, Check, Repeat, Star, Sun } from 'lucide-react';
import { formatDueDateLabel, isOverdue } from '../domain/plannerDates';
import type { TaskItem, TaskStep } from '../types/planner';

interface TaskRowProps {
  task: TaskItem;
  listName?: string;
  steps: TaskStep[];
  inMyDay: boolean;
  todayStr: string;
  selected: boolean;
  showListBadge: boolean;
  onSelect: () => void;
  onToggleComplete: () => void;
  onToggleImportant: () => void;
}

export function TaskRow({
  task,
  listName,
  steps,
  inMyDay,
  todayStr,
  selected,
  showListBadge,
  onSelect,
  onToggleComplete,
  onToggleImportant,
}: TaskRowProps) {
  const completed = task.completedAt !== null;
  const overdue = isOverdue(task, todayStr);
  const doneSteps = steps.filter((s) => s.completedAt !== null).length;

  return (
    <div
      className={`task-card ${selected ? 'is-selected' : ''} ${completed ? 'is-done' : ''}`}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <button
        type="button"
        className={`check-ring ${completed ? 'is-checked' : ''}`}
        aria-label={completed ? `取消完成 ${task.title}` : `完成 ${task.title}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleComplete();
        }}
      >
        {completed && <Check size={13} strokeWidth={2.8} />}
      </button>

      <div className="task-card-body">
        <div className="task-card-title">{task.title}</div>
        {(showListBadge ||
          task.dueDate ||
          steps.length > 0 ||
          task.status === 'DOING' ||
          inMyDay ||
          task.recurring) && (
          <div className="task-card-meta">
            {showListBadge && listName && <span className="meta-pill">{listName}</span>}

            {task.status === 'DOING' && !completed && (
              <span className="meta-pill is-doing">进行中</span>
            )}

            {inMyDay && (
              <span className="meta-pill is-myday">
                <Sun size={12} />
                我的一天
              </span>
            )}

            {task.dueDate && (
              <span className={`meta-pill ${overdue ? 'is-overdue' : ''}`}>
                <Calendar size={12} />
                {formatDueDateLabel(task.dueDate, todayStr)}
              </span>
            )}

            {steps.length > 0 && (
              <span className="meta-pill">
                ✓ {doneSteps}/{steps.length}
              </span>
            )}

            {task.recurring && (
              <span className="meta-pill" title="重复任务">
                <Repeat size={12} />
                重复
              </span>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        className={`star-btn ${task.important ? 'is-starred' : ''}`}
        aria-label={task.important ? `取消重要 ${task.title}` : `标为重要 ${task.title}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleImportant();
        }}
      >
        <Star size={17} fill={task.important ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
}
