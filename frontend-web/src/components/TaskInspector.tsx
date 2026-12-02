import { useState, type FormEvent } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Plus,
  Repeat,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { addDays, formatDueDateLabel, getNextMonday } from '../domain/plannerDates';
import type { TaskItem, TaskList, TaskStatus, TaskStep } from '../types/planner';
import type { EditTaskPayload } from '../state/usePlannerStore';

interface TaskInspectorProps {
  task: TaskItem;
  lists: TaskList[];
  steps: TaskStep[];
  inMyDay: boolean;
  todayStr: string;
  onClose: () => void;
  onEditTask: (task: TaskItem, patch: EditTaskPayload) => Promise<void>;
  onToggleComplete: (task: TaskItem) => Promise<void>;
  onSetStatus: (task: TaskItem, status: TaskStatus) => Promise<void>;
  onToggleImportant: (task: TaskItem) => Promise<void>;
  onSetMyDay: (taskId: number, included: boolean) => Promise<void>;
  onSetDueDate: (task: TaskItem, dueDate: string | null) => Promise<void>;
  onDeleteTask: (taskId: number) => Promise<void>;
  onCreateStep: (taskId: number, title: string) => Promise<void>;
  onEditStep: (step: TaskStep, title: string) => Promise<void>;
  onToggleStep: (step: TaskStep) => Promise<void>;
  onDeleteStep: (step: TaskStep) => Promise<void>;
}

const STATUS_ITEMS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'TODO', label: '待办' },
  { value: 'DOING', label: '进行中' },
  { value: 'DONE', label: '已完成' },
];

export function TaskInspector({
  task,
  lists,
  steps,
  inMyDay,
  todayStr,
  onClose,
  onEditTask,
  onToggleComplete,
  onSetStatus,
  onToggleImportant,
  onSetMyDay,
  onSetDueDate,
  onDeleteTask,
  onCreateStep,
  onEditStep,
  onToggleStep,
  onDeleteStep,
}: TaskInspectorProps) {
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [notesDraft, setNotesDraft] = useState(task.notes ?? '');
  const [newStepTitle, setNewStepTitle] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const sortedSteps = [...steps].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const doneSteps = sortedSteps.filter((s) => s.completedAt !== null).length;
  const stepPercent = sortedSteps.length > 0 ? Math.round((doneSteps / sortedSteps.length) * 100) : 0;
  const completed = task.completedAt !== null;

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleDraft(task.title);
      return;
    }
    if (trimmed !== task.title) {
      void onEditTask(task, { title: trimmed });
    }
  };

  const commitNotes = () => {
    const normalizedDraft = notesDraft.trim() ? notesDraft : null;
    const normalizedCurrent = task.notes ?? null;
    if (normalizedDraft !== normalizedCurrent) {
      void onEditTask(task, { notes: normalizedDraft });
    }
  };

  const handleAddStep = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newStepTitle.trim();
    if (!trimmed) {
      return;
    }
    await onCreateStep(task.id, trimmed);
    setNewStepTitle('');
  };

  return (
    <aside className="inspector-drawer" aria-label="任务详情面板">
      <div className="inspector-header">
        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
          任务详情 · #{task.id}
        </span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭详情面板">
          <X size={17} />
        </button>
      </div>

      <div className="inspector-body">
        <div className="inspector-title-row">
          <button
            type="button"
            className={`check-ring ${completed ? 'is-checked' : ''}`}
            style={{ marginTop: 6 }}
            aria-label={completed ? '取消完成任务' : '完成任务'}
            onClick={() => void onToggleComplete(task)}
          >
            {completed && <Check size={13} strokeWidth={2.8} />}
          </button>

          <textarea
            className="inspector-title-input"
            rows={2}
            maxLength={255}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                (e.currentTarget as HTMLTextAreaElement).blur();
              }
            }}
            aria-label="编辑任务标题"
          />

          <button
            type="button"
            className={`star-btn ${task.important ? 'is-starred' : ''}`}
            style={{ marginTop: 4 }}
            aria-label={task.important ? '取消重要' : '标为重要'}
            onClick={() => void onToggleImportant(task)}
          >
            <Star size={18} fill={task.important ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div>
          <div className="inspector-section-title" style={{ marginBottom: 6 }}>
            <span>看板状态</span>
          </div>
          <div className="segmented-status" role="group" aria-label="切换任务状态">
            {STATUS_ITEMS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`segment-btn ${task.status === item.value ? 'is-active' : ''}`}
                onClick={() => void onSetStatus(task, item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <section className="inspector-card" aria-label="子任务步骤">
          <div className="inspector-section-title">
            <span>子任务步骤</span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {doneSteps}/{sortedSteps.length}
            </span>
          </div>

          {sortedSteps.length > 0 && (
            <div className="step-progress-bar">
              <div className="step-progress-fill" style={{ width: `${stepPercent}%` }} />
            </div>
          )}

          {sortedSteps.map((step) => (
            <StepItemRow
              key={step.id}
              step={step}
              onToggle={() => void onToggleStep(step)}
              onEdit={(title) => void onEditStep(step, title)}
              onDelete={() => void onDeleteStep(step)}
            />
          ))}

          <form
            onSubmit={handleAddStep}
            style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 2 }}
          >
            <Plus size={15} style={{ color: 'var(--accent-indigo)', flexShrink: 0 }} />
            <input
              type="text"
              className="new-list-input"
              maxLength={255}
              placeholder="添加子任务步骤…"
              value={newStepTitle}
              onChange={(e) => setNewStepTitle(e.target.value)}
              aria-label="添加子任务步骤"
            />
            {newStepTitle.trim() && (
              <button type="submit" className="btn-secondary" style={{ padding: '4px 10px' }}>
                添加
              </button>
            )}
          </form>
        </section>

        <section className="inspector-card" aria-label="日程与属性">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '0.88rem' }}>
              <Sun size={16} style={{ color: inMyDay ? 'var(--accent-gold)' : 'var(--text-muted)' }} />
              添加到「我的一天」
            </span>
            <button
              type="button"
              className={`pill-toggle ${inMyDay ? 'is-active' : ''}`}
              onClick={() => void onSetMyDay(task.id, !inMyDay)}
            >
              {inMyDay ? '已加入今日' : '加入'}
            </button>
          </div>

          <div className="rail-divider" style={{ margin: '2px 0' }} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="inspector-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={14} />
                到期日
              </span>
              {task.dueDate && <span>{formatDueDateLabel(task.dueDate, todayStr)}</span>}
            </div>

            <div className="quick-add-chips">
              <button
                type="button"
                className={`mini-chip ${task.dueDate === todayStr ? 'is-active' : ''}`}
                onClick={() => void onSetDueDate(task, todayStr)}
              >
                今天
              </button>
              <button
                type="button"
                className={`mini-chip ${task.dueDate === addDays(todayStr, 1) ? 'is-active' : ''}`}
                onClick={() => void onSetDueDate(task, addDays(todayStr, 1))}
              >
                明天
              </button>
              <button
                type="button"
                className={`mini-chip ${task.dueDate === getNextMonday(todayStr) ? 'is-active' : ''}`}
                onClick={() => void onSetDueDate(task, getNextMonday(todayStr))}
              >
                下周一
              </button>
              {!task.recurring && task.dueDate && (
                <button
                  type="button"
                  className="mini-chip"
                  onClick={() => void onSetDueDate(task, null)}
                >
                  清除
                </button>
              )}
            </div>

            <input
              type="date"
              className="modal-input"
              style={{ padding: '6px 10px', fontSize: '0.84rem' }}
              value={task.dueDate ?? ''}
              onChange={(e) => {
                const next = e.target.value || null;
                if (task.recurring && !next) {
                  return;
                }
                void onSetDueDate(task, next);
              }}
              aria-label="设置到期日"
            />
            {task.recurring && (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                此任务为重复任务，完成时自动生成下一期，不可清空到期日。
              </div>
            )}
          </div>

          <div className="rail-divider" style={{ margin: '2px 0' }} />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>所属清单</span>
            <select
              className="mini-select"
              value={task.listId}
              onChange={(e) => void onEditTask(task, { listId: Number(e.target.value) })}
              aria-label="移动到清单"
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          {(task.remindAt || task.recurring) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 2 }}>
              {task.remindAt && (
                <span className="meta-pill">
                  <Bell size={12} />
                  提醒：{new Date(task.remindAt).toLocaleString('zh-CN')}
                </span>
              )}
              {task.recurring && (
                <span className="meta-pill">
                  <Repeat size={12} />
                  重复周期已启用
                </span>
              )}
            </div>
          )}
        </section>

        <div>
          <div className="inspector-section-title" style={{ marginBottom: 6 }}>
            <span>备注</span>
            <span style={{ fontSize: '0.74rem', fontWeight: 400, color: 'var(--text-muted)' }}>
              失焦自动保存
            </span>
          </div>
          <textarea
            className="notes-textarea"
            placeholder="记录背景信息、参考链接或执行细则…"
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={commitNotes}
            aria-label="任务备注"
          />
        </div>
      </div>

      <div className="inspector-footer">
        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
          {task.completedAt ? `完成于 ${new Date(task.completedAt).toLocaleDateString('zh-CN')}` : '进行中事项'}
        </span>
        {confirmDelete ? (
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn-secondary" onClick={() => setConfirmDelete(false)}>
              取消
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={() => void onDeleteTask(task.id)}
            >
              确认删除
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn-danger"
            onClick={() => setConfirmDelete(true)}
            aria-label="删除任务"
          >
            <Trash2 size={14} />
            删除任务
          </button>
        )}
      </div>
    </aside>
  );
}

function StepItemRow({
  step,
  onToggle,
  onEdit,
  onDelete,
}: {
  step: TaskStep;
  onToggle: () => void;
  onEdit: (title: string) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(step.title);
  const done = step.completedAt !== null;

  const commit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft(step.title);
      return;
    }
    if (trimmed !== step.title) {
      onEdit(trimmed);
    }
  };

  return (
    <div className="step-row">
      <button
        type="button"
        className={`check-ring ${done ? 'is-checked' : ''}`}
        style={{ width: 17, height: 17, marginTop: 0 }}
        aria-label={done ? `取消完成步骤 ${step.title}` : `完成步骤 ${step.title}`}
        onClick={onToggle}
      >
        {done && <Check size={11} strokeWidth={2.8} />}
      </button>
      <input
        type="text"
        className={`step-title-input ${done ? 'is-done' : ''}`}
        maxLength={255}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            (e.currentTarget as HTMLInputElement).blur();
          }
        }}
        aria-label={`子任务 ${step.title}`}
      />
      <button
        type="button"
        className="icon-btn"
        style={{ padding: 4 }}
        onClick={onDelete}
        aria-label={`删除步骤 ${step.title}`}
      >
        <X size={14} />
      </button>
    </div>
  );
}
