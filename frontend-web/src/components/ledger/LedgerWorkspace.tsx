import { useMemo, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight, ListOrdered, Plus, Wallet } from 'lucide-react';
import { formatMonthTitle, shiftMonthKey } from '../../domain/ledgerFormat';
import type { useLedgerStore } from '../../state/useLedgerStore';
import type { LedgerAccount, LedgerCategory, LedgerTab, LedgerTransaction } from '../../types/ledger';
import { AssetsView } from './AssetsView';
import { BudgetStatsView } from './BudgetStatsView';
import { QuickRecordSheet } from './QuickRecordSheet';
import { TransactionListView } from './TransactionListView';

interface LedgerWorkspaceProps {
  store: ReturnType<typeof useLedgerStore>;
  activeTab: LedgerTab;
  onChangeTab: (tab: LedgerTab) => void;
  searchQuery: string;
}

export function LedgerWorkspace({
  store,
  activeTab,
  onChangeTab,
  searchQuery,
}: LedgerWorkspaceProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<LedgerTransaction | null>(null);

  const categoriesById = useMemo(() => {
    const map = new Map<number, LedgerCategory>();
    for (const c of store.categories) {
      map.set(c.id, c);
    }
    return map;
  }, [store.categories]);

  const accountsById = useMemo(() => {
    const map = new Map<number, LedgerAccount>();
    for (const a of store.accounts) {
      map.set(a.id, a);
    }
    return map;
  }, [store.accounts]);

  const handleOpenCreate = () => {
    setEditingTx(null);
    setSheetOpen(true);
  };

  const handleOpenEdit = (tx: LedgerTransaction) => {
    setEditingTx(tx);
    setSheetOpen(true);
  };

  return (
    <div className="ledger-workspace">
      {/* 顶部账本与月份控制栏 */}
      <div className="ledger-toolbar">
        <div className="ledger-toolbar-left">
          <select
            className="mini-select"
            value={store.activeBookId}
            onChange={(e) => void store.switchBook(Number(e.target.value))}
            aria-label="选择账本"
          >
            {store.books.map((book) => (
              <option key={book.id} value={book.id}>
                {book.name}
              </option>
            ))}
          </select>

          <div className="month-stepper">
            <button
              type="button"
              className="icon-btn"
              onClick={() => void store.switchMonth(shiftMonthKey(store.activeMonth, -1))}
              aria-label="上个月"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="month-stepper-label">{formatMonthTitle(store.activeMonth)}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => void store.switchMonth(shiftMonthKey(store.activeMonth, 1))}
              aria-label="下个月"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="ledger-toolbar-right">
          <div className="segmented-status ledger-desktop-tabs" role="tablist" aria-label="记账视图">
            <button
              type="button"
              className={`segment-btn ${activeTab === 'timeline' ? 'is-active' : ''}`}
              onClick={() => onChangeTab('timeline')}
            >
              明细
            </button>
            <button
              type="button"
              className={`segment-btn ${activeTab === 'assets' ? 'is-active' : ''}`}
              onClick={() => onChangeTab('assets')}
            >
              资产
            </button>
            <button
              type="button"
              className={`segment-btn ${activeTab === 'stats' ? 'is-active' : ''}`}
              onClick={() => onChangeTab('stats')}
            >
              预算统计
            </button>
          </div>

          <button type="button" className="btn-primary ledger-desktop-add-btn" onClick={handleOpenCreate}>
            <Plus size={16} />
            <span>记一笔</span>
          </button>
        </div>
      </div>

      {/* 主视图 */}
      {activeTab === 'timeline' && (
        <TransactionListView
          transactions={store.transactions}
          summary={store.monthSummary}
          categoriesById={categoriesById}
          accountsById={accountsById}
          todayStr={store.todayStr}
          searchQuery={searchQuery}
          onEditTransaction={handleOpenEdit}
          onDeleteTransaction={store.removeTransaction}
          onOpenQuickRecord={handleOpenCreate}
        />
      )}

      {activeTab === 'assets' && (
        <AssetsView
          accounts={store.accounts}
          onCreateAccount={store.addAccount}
          onAdjustBalance={store.adjustAccountBalance}
          onDeleteAccount={store.removeAccount}
        />
      )}

      {activeTab === 'stats' && (
        <BudgetStatsView
          monthKey={store.activeMonth}
          todayStr={store.todayStr}
          transactions={store.transactions}
          summary={store.monthSummary}
          categoriesById={categoriesById}
          accountsById={accountsById}
          onSaveBudget={store.saveMonthlyBudget}
        />
      )}

      {/* 手机端底部拇指操作栏 */}
      <nav className="mobile-ledger-dock" aria-label="移动端记账导航">
        <button
          type="button"
          className={`mobile-dock-btn ${activeTab === 'timeline' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('timeline')}
        >
          <ListOrdered size={18} />
          <span>明细</span>
        </button>
        <button
          type="button"
          className={`mobile-dock-btn ${activeTab === 'assets' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('assets')}
        >
          <Wallet size={18} />
          <span>资产</span>
        </button>
        <button
          type="button"
          className="mobile-dock-fab"
          onClick={handleOpenCreate}
          aria-label="记一笔"
        >
          <Plus size={20} />
          <span>记一笔</span>
        </button>
        <button
          type="button"
          className={`mobile-dock-btn ${activeTab === 'stats' ? 'is-active' : ''}`}
          onClick={() => onChangeTab('stats')}
        >
          <BarChart3 size={18} />
          <span>统计</span>
        </button>
      </nav>

      <QuickRecordSheet
        isOpen={sheetOpen}
        bookId={store.activeBookId}
        accounts={store.accounts}
        categories={store.categories}
        todayStr={store.todayStr}
        editingTx={editingTx}
        onClose={() => {
          setSheetOpen(false);
          setEditingTx(null);
        }}
        onSave={store.saveTransaction}
        onCreateCategory={store.addCategory}
      />
    </div>
  );
}
