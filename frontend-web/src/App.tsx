import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Menu, Search, X } from 'lucide-react';
import { BoardView } from './components/BoardView';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { TaskInspector } from './components/TaskInspector';
import { TaskListWorkspace } from './components/TaskListWorkspace';
import { LedgerWorkspace } from './components/ledger/LedgerWorkspace';
import {
  DEFAULT_ZONE_ID,
  computeMyDaySuggestions,
  computeMyDayTaskIds,
  formatHeaderDate,
  getTodayString,
  isOverdue,
} from './domain/plannerDates';
import { useLedgerStore } from './state/useLedgerStore';
import { usePlannerStore } from './state/usePlannerStore';
import type { LedgerTab, ToolboxModule } from './types/ledger';
import type { TaskStep, ViewSelection } from './types/planner';

const THEME_STORAGE_KEY = 'yakooo.web.theme';
const MODULE_STORAGE_KEY = 'yakooo.web.module';

function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // 忽略存储不可用情况
  }
  return 'light';
}

function loadInitialModule(): ToolboxModule {
  try {
    const saved = localStorage.getItem(MODULE_STORAGE_KEY);
    if (saved === 'ledger' || saved === 'planner') {
      return saved;
    }
  } catch {
    // 忽略存储不可用情况
  }
  return 'planner';
}

export function App() {
  const store = usePlannerStore();
  const { snapshot, connectionMode } = store;

  const [theme, setTheme] = useState<'light' | 'dark'>(loadInitialTheme);
  const [activeModule, setActiveModule] = useState<ToolboxModule>(loadInitialModule);
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('timeline');
  const [selection, setSelection] = useState<ViewSelection>({ type: 'my-day' });
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCompleted, setShowCompleted] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const ledgerStore = useLedgerStore({
    backendUrl: store.backendUrl,
    connectionMode,
    onNotify: store.pushToast,
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // 忽略存储不可用情况
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(MODULE_STORAGE_KEY, activeModule);
    } catch {
      // 忽略存储不可用情况
    }
  }, [activeModule]);

  const todayStr = getTodayString(DEFAULT_ZONE_ID);

  const stepsByTask = useMemo(() => {
    const map = new Map<number, TaskStep[]>();
    for (const step of snapshot.steps) {
      const list = map.get(step.taskId);
      if (list) {
        list.push(step);
      } else {
        map.set(step.taskId, [step]);
      }
    }
    return map;
  }, [snapshot.steps]);

  const myDayIds = useMemo(
    () => computeMyDayTaskIds(snapshot.tasks, snapshot.myDay, todayStr, DEFAULT_ZONE_ID),
    [snapshot.myDay, snapshot.tasks, todayStr],
  );

  const myDaySuggestions = useMemo(
    () => computeMyDaySuggestions(snapshot.tasks, snapshot.myDay, todayStr),
    [snapshot.myDay, snapshot.tasks, todayStr],
  );

  const counts = useMemo(() => {
    const byList = new Map<number, number>();
    let important = 0;
    let planned = 0;
    let overdue = 0;

    for (const task of snapshot.tasks) {
      const open = task.completedAt === null;
      if (open) {
        byList.set(task.listId, (byList.get(task.listId) ?? 0) + 1);
        if (task.dueDate !== null || task.remindAt !== null) {
          planned += 1;
        }
        if (isOverdue(task, todayStr)) {
          overdue += 1;
        }
      }
      if (task.important && open) {
        important += 1;
      }
    }

    const myDayOpen = snapshot.tasks.filter(
      (t) => myDayIds.has(t.id) && t.completedAt === null,
    ).length;

    return {
      myDay: myDayOpen,
      important,
      planned,
      overdue,
      byList,
    };
  }, [myDayIds, snapshot.tasks, todayStr]);

  const selectedTask = useMemo(
    () => snapshot.tasks.find((t) => t.id === selectedTaskId) ?? null,
    [selectedTaskId, snapshot.tasks],
  );

  const headerMeta = useMemo(() => {
    if (activeModule === 'ledger') {
      const activeBook = ledgerStore.books.find((b) => b.id === ledgerStore.activeBookId);
      const bookName = activeBook?.name ?? '日常账本';
      switch (ledgerTab) {
        case 'timeline':
          return {
            eyebrow: `LEDGER · ${bookName}`,
            title: '记账流水',
            subtitle: `${formatHeaderDate(todayStr)} · 支持一句话秒记与离线记账`,
          };
        case 'assets':
          return {
            eyebrow: `ASSETS · ${bookName}`,
            title: '资产账户',
            subtitle: `共 ${ledgerStore.accounts.length} 个账户 · 实时核算净资产与负债`,
          };
        case 'stats':
          return {
            eyebrow: `ANALYTICS · ${bookName}`,
            title: '预算与统计',
            subtitle: '月度预算控制、每日趋势与分类排行',
          };
      }
    }

    switch (selection.type) {
      case 'my-day':
        return {
          eyebrow: 'FOCUS · 今日手帐',
          title: '我的一天',
          subtitle: formatHeaderDate(todayStr),
        };
      case 'important':
        return {
          eyebrow: 'PRIORITY · 星标筛选',
          title: '重要',
          subtitle: `共 ${counts.important} 项待处理星标任务`,
        };
      case 'planned':
        return {
          eyebrow: 'SCHEDULE · 日程编排',
          title: '计划内',
          subtitle:
            counts.overdue > 0
              ? `${counts.planned} 项待办日程 · 其中 ${counts.overdue} 项已逾期`
              : `${counts.planned} 项带到期日或提醒的任务`,
        };
      case 'board':
        return {
          eyebrow: 'KANBAN · 状态流转',
          title: '看板视图',
          subtitle: `${formatHeaderDate(todayStr)} · 拖拽卡片可跨列切换状态与排序`,
        };
      case 'list': {
        const current = snapshot.lists.find((l) => l.id === selection.listId);
        return {
          eyebrow: current?.kind === 'DEFAULT' ? 'INBOX · 默认清单' : 'LIST · 自定义清单',
          title: current?.name ?? '清单',
          subtitle: `${counts.byList.get(selection.listId) ?? 0} 项未完成任务`,
        };
      }
    }
  }, [
    activeModule,
    counts,
    ledgerStore.accounts.length,
    ledgerStore.activeBookId,
    ledgerStore.books,
    ledgerTab,
    selection,
    snapshot.lists,
    todayStr,
  ]);

  const handleDeleteTask = async (taskId: number) => {
    await store.deleteTask(taskId);
    if (selectedTaskId === taskId) {
      setSelectedTaskId(null);
    }
  };

  const handleChangeModule = (next: ToolboxModule) => {
    setActiveModule(next);
    setSearchQuery('');
    if (next === 'ledger') {
      setSelectedTaskId(null);
    }
  };

  const handleRefresh = () => {
    void store.refresh();
    if (activeModule === 'ledger') {
      void ledgerStore.refresh();
    }
  };

  return (
    <div className="app-shell">
      <div
        className={`mobile-backdrop ${mobileMenuOpen ? 'is-open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      <Sidebar
        isOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        activeModule={activeModule}
        onChangeModule={handleChangeModule}
        selection={selection}
        onSelect={setSelection}
        lists={snapshot.lists}
        counts={counts}
        onCreateList={store.createList}
        ledgerTab={ledgerTab}
        onSelectLedgerTab={setLedgerTab}
        books={ledgerStore.books}
        activeBookId={ledgerStore.activeBookId}
        onSelectBook={(id) => void ledgerStore.switchBook(id)}
        onCreateBook={ledgerStore.addBook}
        connectionMode={connectionMode}
        isSyncing={store.isSyncing || ledgerStore.loading}
        onRefresh={handleRefresh}
        onOpenSettings={() => setSettingsOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      <main className="main-workspace">
        <header className="workspace-header">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="打开导航菜单"
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="view-eyebrow">{headerMeta.eyebrow}</div>
              <h1 className="view-title">{headerMeta.title}</h1>
              <p className="view-subtitle">{headerMeta.subtitle}</p>
            </div>
          </div>

          <div className="header-tools">
            <div className="mobile-module-pill" aria-label="快速切换功能模块">
              <button
                type="button"
                className={`pill-toggle ${activeModule === 'planner' ? 'is-active' : ''}`}
                onClick={() => handleChangeModule('planner')}
              >
                任务
              </button>
              <button
                type="button"
                className={`pill-toggle ${activeModule === 'ledger' ? 'is-active' : ''}`}
                onClick={() => handleChangeModule('ledger')}
              >
                记账
              </button>
            </div>

            <label className="search-box">
              <Search size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <input
                type="search"
                placeholder={activeModule === 'ledger' ? '搜索分类、账户或备注…' : '搜索任务或备注…'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label={activeModule === 'ledger' ? '搜索流水' : '搜索任务'}
              />
            </label>

            {activeModule === 'planner' && selection.type !== 'board' && selection.type !== 'planned' && (
              <button
                type="button"
                className={`pill-toggle ${showCompleted ? 'is-active' : ''}`}
                onClick={() => setShowCompleted((v) => !v)}
              >
                {showCompleted ? <Eye size={14} /> : <EyeOff size={14} />}
                {showCompleted ? '显示已完成' : '隐藏已完成'}
              </button>
            )}
          </div>
        </header>

        {activeModule === 'planner' && connectionMode === 'offline' && (
          <div className="offline-banner" role="alert">
            <div className="offline-banner-text">
              <strong>未连接到 Yakooo 后端</strong>（{store.errorMessage ?? '请确认 backend 在 8080 端口运行'}）。你可以重试连接，或先载入示例数据预览界面。
            </div>
            <div className="offline-banner-actions">
              <button type="button" className="btn-secondary" onClick={store.enterDemoMode}>
                载入示例数据
              </button>
              <button type="button" className="btn-primary" onClick={() => void store.refresh()}>
                重试连接
              </button>
            </div>
          </div>
        )}

        {activeModule === 'ledger' && ledgerStore.isLocalMode && (
          <div className="offline-banner is-demo">
            <div className="offline-banner-text">
              当前处于<strong>离线本地记账模式</strong>，你的收支流水与资产余额已自动保存在本机浏览器中。
            </div>
            <div className="offline-banner-actions">
              <button type="button" className="btn-primary" onClick={handleRefresh}>
                尝试连接后端
              </button>
            </div>
          </div>
        )}

        {activeModule === 'planner' && connectionMode === 'demo' && (
          <div className="offline-banner is-demo">
            <div className="offline-banner-text">
              当前处于<strong>本地示例模式</strong>，你的编辑与看板拖拽仅在当前浏览器生效。
            </div>
            <div className="offline-banner-actions">
              <button type="button" className="btn-primary" onClick={() => void store.refresh()}>
                连接真实后端
              </button>
            </div>
          </div>
        )}

        <div className={`workspace-scroll ${activeModule === 'ledger' ? 'is-ledger-scroll' : ''}`}>
          {activeModule === 'ledger' ? (
            <LedgerWorkspace
              store={ledgerStore}
              activeTab={ledgerTab}
              onChangeTab={setLedgerTab}
              searchQuery={searchQuery}
            />
          ) : selection.type === 'board' ? (
            <BoardView
              lists={snapshot.lists}
              tasks={snapshot.tasks}
              stepsByTask={stepsByTask}
              todayStr={todayStr}
              searchQuery={searchQuery}
              selectedTaskId={selectedTaskId}
              onSelectTask={setSelectedTaskId}
              onCreateTask={store.createTask}
              onMoveBoardTask={store.moveBoardTask}
              onToggleImportant={store.toggleImportant}
              onToggleComplete={store.toggleTaskCompleted}
            />
          ) : (
            <TaskListWorkspace
              selection={selection}
              lists={snapshot.lists}
              tasks={snapshot.tasks}
              stepsByTask={stepsByTask}
              myDayIds={myDayIds}
              myDaySuggestions={myDaySuggestions}
              todayStr={todayStr}
              searchQuery={searchQuery}
              showCompleted={showCompleted}
              selectedTaskId={selectedTaskId}
              onSelectTask={setSelectedTaskId}
              onCreateTask={store.createTask}
              onToggleComplete={store.toggleTaskCompleted}
              onToggleImportant={store.toggleImportant}
              onAddSuggestionToMyDay={(taskId) => store.setMyDay(taskId, true, todayStr)}
            />
          )}
        </div>
      </main>

      {activeModule === 'planner' && selectedTask && (
        <TaskInspector
          key={selectedTask.id}
          task={selectedTask}
          lists={snapshot.lists}
          steps={stepsByTask.get(selectedTask.id) ?? []}
          inMyDay={myDayIds.has(selectedTask.id)}
          todayStr={todayStr}
          onClose={() => setSelectedTaskId(null)}
          onEditTask={store.editTask}
          onToggleComplete={store.toggleTaskCompleted}
          onSetStatus={store.setTaskStatus}
          onToggleImportant={store.toggleImportant}
          onSetMyDay={(taskId, included) => store.setMyDay(taskId, included, todayStr)}
          onSetDueDate={store.setDueDate}
          onDeleteTask={handleDeleteTask}
          onCreateStep={store.createStep}
          onEditStep={store.editStep}
          onToggleStep={store.toggleStepCompleted}
          onDeleteStep={store.deleteStep}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          backendUrl={store.backendUrl}
          serverId={snapshot.serverId}
          connectionMode={connectionMode}
          onClose={() => setSettingsOpen(false)}
          onSaveBackendUrl={store.updateBackendUrl}
          onSwitchToDemo={store.enterDemoMode}
        />
      )}

      {store.toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {store.toasts.map((toast) => (
            <div key={toast.id} className={`toast-item ${toast.kind === 'error' ? 'is-error' : ''}`}>
              <span>{toast.text}</span>
              <button
                type="button"
                className="icon-btn"
                style={{ padding: 2 }}
                onClick={() => store.dismissToast(toast.id)}
                aria-label="关闭提示"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
