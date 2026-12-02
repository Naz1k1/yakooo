import { useState, type FormEvent } from 'react';
import { Calendar, Plus, Star, Sun } from 'lucide-react';
import { addDays } from '../domain/plannerDates';
import type { TaskList } from '../types/planner';
import type { CreateTaskPayload } from '../state/usePlannerStore';

interface QuickAddBarProps {
  lists: TaskList[];
  defaultListId: number;
  lockListId?: number;
  defaultImportant?: boolean;
  defaultInMyDay?: boolean;
  defaultDueDate?: string | null;
  todayStr: string;
  placeholder: string;
  onCreate: (payload: CreateTaskPayload) => Promise<void>;
}

export function QuickAddBar({
  lists,
  defaultListId,
  lockListId,
  defaultImportant = false,
  defaultInMyDay = false,
  defaultDueDate = null,
  todayStr,
  placeholder,
  onCreate,
}: QuickAddBarProps) {
  const [title, setTitle] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [listId, setListId] = useState<number>(lockListId ?? defaultListId);
  const [important, setImportant] = useState(defaultImportant);
  const [inMyDay, setInMyDay] = useState(defaultInMyDay);
  const [dueDate, setDueDate] = useState<string>(defaultDueDate ?? '');
  const [submitting, setSubmitting] = useState(false);

  const effectiveListId = lockListId ?? (lists.some((l) => l.id === listId) ? listId : defaultListId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || submitting || !effectiveListId) {
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({
        listId: effectiveListId,
        title: trimmed,
        dueDate: dueDate || null,
        important,
        inMyDay,
      });
      setTitle('');
      setImportant(defaultImportant);
      setInMyDay(defaultInMyDay);
      setDueDate(defaultDueDate ?? '');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="quick-add-card" onSubmit={handleSubmit}>
      <div className="quick-add-row">
        <Plus size={18} style={{ color: 'var(--accent-indigo)', flexShrink: 0 }} />
        <input
          className="quick-add-input"
          type="text"
          value={title}
          maxLength={255}
          placeholder={placeholder}
          onFocus={() => setExpanded(true)}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="添加任务标题"
        />
        <button
          type="submit"
          className="btn-primary"
          disabled={!title.trim() || submitting || !effectiveListId}
        >
          添加
        </button>
      </div>

      {(expanded || title.trim().length > 0) && (
        <div className="quick-add-options">
          <div className="quick-add-chips">
            {!lockListId && lists.length > 0 && (
              <select
                className="mini-select"
                value={effectiveListId}
                onChange={(e) => setListId(Number(e.target.value))}
                aria-label="选择所属清单"
              >
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    清单：{l.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className={`mini-chip ${dueDate === todayStr ? 'is-active' : ''}`}
              onClick={() => setDueDate(dueDate === todayStr ? '' : todayStr)}
            >
              <Calendar size={13} />
              今天
            </button>

            <button
              type="button"
              className={`mini-chip ${dueDate === addDays(todayStr, 1) ? 'is-active' : ''}`}
              onClick={() => {
                const tomorrow = addDays(todayStr, 1);
                setDueDate(dueDate === tomorrow ? '' : tomorrow);
              }}
            >
              明天
            </button>

            <input
              type="date"
              className="mini-date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label="自定义到期日"
            />

            <button
              type="button"
              className={`mini-chip ${inMyDay ? 'is-gold' : ''}`}
              onClick={() => setInMyDay((v) => !v)}
            >
              <Sun size={13} />
              我的一天
            </button>

            <button
              type="button"
              className={`mini-chip ${important ? 'is-gold' : ''}`}
              onClick={() => setImportant((v) => !v)}
            >
              <Star size={13} />
              重要
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
