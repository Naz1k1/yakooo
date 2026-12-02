import { useState, type FormEvent } from 'react';
import {
  CalendarRange,
  Columns3,
  ListTodo,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Star,
  Sun,
  SunMedium,
} from 'lucide-react';
import type { ConnectionMode, TaskList, ViewSelection } from '../types/planner';
import { YakoooLogo } from './YakoooLogo';

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  selection: ViewSelection;
  onSelect: (next: ViewSelection) => void;
  lists: TaskList[];
  counts: {
    myDay: number;
    important: number;
    planned: number;
    overdue: number;
    byList: Map<number, number>;
  };
  onCreateList: (name: string) => Promise<void>;
  connectionMode: ConnectionMode;
  isSyncing: boolean;
  onRefresh: () => void;
  onOpenSettings: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function Sidebar({
  isOpen,
  onCloseMobile,
  selection,
  onSelect,
  lists,
  counts,
  onCreateList,
  connectionMode,
  isSyncing,
  onRefresh,
  onOpenSettings,
  theme,
  onToggleTheme,
}: SidebarProps) {
  const [newListName, setNewListName] = useState('');
  const [creating, setCreating] = useState(false);

  const handleSelect = (next: ViewSelection) => {
    onSelect(next);
    onCloseMobile();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed || creating) {
      return;
    }
    setCreating(true);
    try {
      await onCreateList(trimmed);
      setNewListName('');
    } finally {
      setCreating(false);
    }
  };

  const statusText =
    connectionMode === 'connected'
      ? isSyncing
        ? '同步中…'
        : '已连接后端'
      : connectionMode === 'connecting'
        ? '正在连接…'
        : connectionMode === 'demo'
          ? '本地示例模式'
          : '后端未连接';

  return (
    <aside className={`sidebar ${isOpen ? 'is-open' : ''}`} aria-label="主导航">
      <div className="brand-header">
        <div className="brand-mark">
          <YakoooLogo size={32} />
          <div>
            <div className="brand-title">Yakooo</div>
            <div className="brand-subtitle">暮蓝手帐 · 规划与同步</div>
          </div>
        </div>
      </div>

      <nav className="nav-section" aria-label="智能视图">
        <button
          type="button"
          className={`nav-item ${selection.type === 'my-day' ? 'is-active' : ''}`}
          onClick={() => handleSelect({ type: 'my-day' })}
        >
          <span className="nav-item-left">
            <Sun size={17} />
            <span className="nav-item-label">我的一天</span>
          </span>
          {counts.myDay > 0 && <span className="nav-count">{counts.myDay}</span>}
        </button>

        <button
          type="button"
          className={`nav-item ${selection.type === 'important' ? 'is-active' : ''}`}
          onClick={() => handleSelect({ type: 'important' })}
        >
          <span className="nav-item-left">
            <Star size={17} />
            <span className="nav-item-label">重要</span>
          </span>
          {counts.important > 0 && <span className="nav-count">{counts.important}</span>}
        </button>

        <button
          type="button"
          className={`nav-item ${selection.type === 'planned' ? 'is-active' : ''}`}
          onClick={() => handleSelect({ type: 'planned' })}
        >
          <span className="nav-item-left">
            <CalendarRange size={17} />
            <span className="nav-item-label">计划内</span>
          </span>
          {counts.planned > 0 && (
            <span className={`nav-count ${counts.overdue > 0 ? 'is-alert' : ''}`}>
              {counts.planned}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`nav-item ${selection.type === 'board' ? 'is-active' : ''}`}
          onClick={() => handleSelect({ type: 'board' })}
        >
          <span className="nav-item-left">
            <Columns3 size={17} />
            <span className="nav-item-label">看板</span>
          </span>
        </button>
      </nav>

      <div className="rail-divider" />

      <div className="nav-section" aria-label="任务清单">
        <div className="nav-section-label">我的清单</div>
        {lists.map((list) => {
          const active = selection.type === 'list' && selection.listId === list.id;
          const openCount = counts.byList.get(list.id) ?? 0;
          return (
            <button
              key={list.id}
              type="button"
              className={`nav-item ${active ? 'is-active' : ''}`}
              onClick={() => handleSelect({ type: 'list', listId: list.id })}
            >
              <span className="nav-item-left">
                <ListTodo size={17} />
                <span className="nav-item-label">{list.name}</span>
              </span>
              {openCount > 0 && <span className="nav-count">{openCount}</span>}
            </button>
          );
        })}

        <form className="new-list-form" onSubmit={handleSubmit}>
          <Plus size={15} />
          <input
            className="new-list-input"
            type="text"
            placeholder="新建清单…"
            maxLength={150}
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            aria-label="新建清单名称"
          />
        </form>
      </div>

      <div className="sidebar-footer">
        <div className="connection-pill">
          <span className="connection-status">
            <span className={`status-dot ${connectionMode}`} />
            <span className="nav-item-label">{statusText}</span>
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={onRefresh}
            title="立即同步快照"
            aria-label="立即同步快照"
          >
            <RefreshCw size={14} className={isSyncing ? 'spin' : ''} />
          </button>
        </div>

        <div className="rail-actions">
          <button type="button" className="icon-btn" onClick={onToggleTheme}>
            {theme === 'light' ? <Moon size={15} /> : <SunMedium size={15} />}
            <span>{theme === 'light' ? '深夜模式' : '暖纸模式'}</span>
          </button>
          <button type="button" className="icon-btn" onClick={onOpenSettings}>
            <Settings size={15} />
            <span>设置</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
