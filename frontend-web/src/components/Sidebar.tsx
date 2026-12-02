import { useState, type FormEvent } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarRange,
  CheckSquare,
  Columns3,
  ListOrdered,
  ListTodo,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Star,
  Sun,
  SunMedium,
  Wallet,
} from 'lucide-react';
import type { LedgerBook, LedgerTab, ToolboxModule } from '../types/ledger';
import type { ConnectionMode, TaskList, ViewSelection } from '../types/planner';
import { YakoooLogo } from './YakoooLogo';

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  activeModule: ToolboxModule;
  onChangeModule: (next: ToolboxModule) => void;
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
  ledgerTab: LedgerTab;
  onSelectLedgerTab: (tab: LedgerTab) => void;
  books: LedgerBook[];
  activeBookId: number;
  onSelectBook: (bookId: number) => void;
  onCreateBook: (name: string) => Promise<void>;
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
  activeModule,
  onChangeModule,
  selection,
  onSelect,
  lists,
  counts,
  onCreateList,
  ledgerTab,
  onSelectLedgerTab,
  books,
  activeBookId,
  onSelectBook,
  onCreateBook,
  connectionMode,
  isSyncing,
  onRefresh,
  onOpenSettings,
  theme,
  onToggleTheme,
}: SidebarProps) {
  const [newListName, setNewListName] = useState('');
  const [newBookName, setNewBookName] = useState('');
  const [creating, setCreating] = useState(false);

  const handleSelect = (next: ViewSelection) => {
    onSelect(next);
    onCloseMobile();
  };

  const handleSelectLedger = (tab: LedgerTab) => {
    onSelectLedgerTab(tab);
    onCloseMobile();
  };

  const handleSubmitList = async (e: FormEvent) => {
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

  const handleSubmitBook = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newBookName.trim();
    if (!trimmed || creating) {
      return;
    }
    setCreating(true);
    try {
      await onCreateBook(trimmed);
      setNewBookName('');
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
          : activeModule === 'ledger'
            ? '离线本地记账'
            : '后端未连接';

  return (
    <aside className={`sidebar ${isOpen ? 'is-open' : ''}`} aria-label="主导航">
      <div className="brand-header">
        <div className="brand-mark">
          <YakoooLogo size={32} />
          <div>
            <div className="brand-title">Yakooo</div>
            <div className="brand-subtitle">个人功能箱 · 任务与记账</div>
          </div>
        </div>

        <div className="toolbox-switcher" role="tablist" aria-label="功能箱模块切换">
          <button
            type="button"
            role="tab"
            aria-selected={activeModule === 'planner'}
            className={`toolbox-tab ${activeModule === 'planner' ? 'is-active' : ''}`}
            onClick={() => {
              onChangeModule('planner');
              onCloseMobile();
            }}
          >
            <CheckSquare size={14} />
            <span>任务</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeModule === 'ledger'}
            className={`toolbox-tab ${activeModule === 'ledger' ? 'is-active' : ''}`}
            onClick={() => {
              onChangeModule('ledger');
              onCloseMobile();
            }}
          >
            <Wallet size={14} />
            <span>记账</span>
          </button>
        </div>
      </div>

      {activeModule === 'planner' ? (
        <>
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

            <form className="new-list-form" onSubmit={handleSubmitList}>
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
        </>
      ) : (
        <>
          <nav className="nav-section" aria-label="记账视图">
            <button
              type="button"
              className={`nav-item ${ledgerTab === 'timeline' ? 'is-active' : ''}`}
              onClick={() => handleSelectLedger('timeline')}
            >
              <span className="nav-item-left">
                <ListOrdered size={17} />
                <span className="nav-item-label">流水明细</span>
              </span>
            </button>

            <button
              type="button"
              className={`nav-item ${ledgerTab === 'assets' ? 'is-active' : ''}`}
              onClick={() => handleSelectLedger('assets')}
            >
              <span className="nav-item-left">
                <Wallet size={17} />
                <span className="nav-item-label">资产账户</span>
              </span>
            </button>

            <button
              type="button"
              className={`nav-item ${ledgerTab === 'stats' ? 'is-active' : ''}`}
              onClick={() => handleSelectLedger('stats')}
            >
              <span className="nav-item-left">
                <BarChart3 size={17} />
                <span className="nav-item-label">预算与统计</span>
              </span>
            </button>
          </nav>

          <div className="rail-divider" />

          <div className="nav-section" aria-label="我的账本">
            <div className="nav-section-label">我的账本</div>
            {books.map((book) => (
              <button
                key={book.id}
                type="button"
                className={`nav-item ${book.id === activeBookId ? 'is-active' : ''}`}
                onClick={() => {
                  onSelectBook(book.id);
                  onCloseMobile();
                }}
              >
                <span className="nav-item-left">
                  <BookOpen size={17} />
                  <span className="nav-item-label">{book.name}</span>
                </span>
              </button>
            ))}

            <form className="new-list-form" onSubmit={handleSubmitBook}>
              <Plus size={15} />
              <input
                className="new-list-input"
                type="text"
                placeholder="新建账本…"
                maxLength={100}
                value={newBookName}
                onChange={(e) => setNewBookName(e.target.value)}
                aria-label="新建账本名称"
              />
            </form>
          </div>
        </>
      )}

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
            title="立即同步"
            aria-label="立即同步"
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
