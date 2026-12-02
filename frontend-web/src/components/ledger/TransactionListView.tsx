import { useMemo, useState } from 'react';
import { ArrowRightLeft, Sparkles, Trash2 } from 'lucide-react';
import { formatCents, formatLedgerDateGroup } from '../../domain/ledgerFormat';
import type {
  LedgerAccount,
  LedgerCategory,
  LedgerMonthSummary,
  LedgerTransaction,
  LedgerTxType,
} from '../../types/ledger';
import { CategoryBadge } from './CategoryBadge';

interface TransactionListViewProps {
  transactions: LedgerTransaction[];
  summary: LedgerMonthSummary;
  categoriesById: Map<number, LedgerCategory>;
  accountsById: Map<number, LedgerAccount>;
  todayStr: string;
  searchQuery: string;
  onEditTransaction: (tx: LedgerTransaction) => void;
  onDeleteTransaction: (id: number) => Promise<void>;
  onOpenQuickRecord: () => void;
}

type FilterMode = 'ALL' | LedgerTxType | 'REIMBURSE';

export function TransactionListView({
  transactions,
  summary,
  categoriesById,
  accountsById,
  todayStr,
  searchQuery,
  onEditTransaction,
  onDeleteTransaction,
  onOpenQuickRecord,
}: TransactionListViewProps) {
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterMode === 'REIMBURSE') {
        if (tx.reimburseStatus !== 'PENDING') {
          return false;
        }
      } else if (filterMode !== 'ALL' && tx.type !== filterMode) {
        return false;
      }

      if (!q) {
        return true;
      }
      const cat = tx.categoryId ? categoriesById.get(tx.categoryId) : null;
      const parentCat = cat?.parentId ? categoriesById.get(cat.parentId) : null;
      const acc = accountsById.get(tx.accountId);
      const targetAcc = tx.targetAccountId ? accountsById.get(tx.targetAccountId) : null;
      const haystack = [
        cat?.name,
        parentCat?.name,
        acc?.name,
        targetAcc?.name,
        tx.note,
        tx.merchant,
        ...tx.tags,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [accountsById, categoriesById, filterMode, searchQuery, transactions]);

  const groupedDays = useMemo(() => {
    const map = new Map<
      string,
      { date: string; expenseCents: number; incomeCents: number; items: LedgerTransaction[] }
    >();
    for (const tx of filteredTransactions) {
      let group = map.get(tx.occurredDate);
      if (!group) {
        group = { date: tx.occurredDate, expenseCents: 0, incomeCents: 0, items: [] };
        map.set(tx.occurredDate, group);
      }
      group.items.push(tx);
      if (tx.type === 'EXPENSE') {
        group.expenseCents += tx.amountCents;
      } else if (tx.type === 'INCOME') {
        group.incomeCents += tx.amountCents;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredTransactions]);

  const budgetRemaining = summary.budgetCents > 0 ? summary.budgetCents - summary.expenseCents : 0;
  const budgetRatio =
    summary.budgetCents > 0 ? Math.min(100, Math.round((summary.expenseCents / summary.budgetCents) * 100)) : 0;
  const isOverBudget = summary.budgetCents > 0 && summary.expenseCents > summary.budgetCents;

  return (
    <div className="ledger-view-stack">
      {/* 月度收支概览卡 */}
      <section className="ledger-hero-card" aria-label="本月收支概览">
        <div className="ledger-hero-metrics">
          <div className="ledger-hero-main">
            <span className="ledger-metric-label">本月支出</span>
            <strong className="ledger-metric-value is-expense">¥{formatCents(summary.expenseCents)}</strong>
          </div>
          <div className="ledger-hero-sub-grid">
            <div>
              <span className="ledger-metric-label">本月收入</span>
              <div className="ledger-metric-sub is-income">¥{formatCents(summary.incomeCents)}</div>
            </div>
            <div>
              <span className="ledger-metric-label">本月结余</span>
              <div className="ledger-metric-sub">
                {summary.netCents < 0 ? '-' : ''}¥{formatCents(Math.abs(summary.netCents))}
              </div>
            </div>
          </div>
        </div>

        {summary.budgetCents > 0 && (
          <div className="ledger-budget-strip">
            <div className="ledger-budget-strip-head">
              <span>
                月度预算 ¥{formatCents(summary.budgetCents)} ·{' '}
                {isOverBudget
                  ? `已超支 ¥${formatCents(Math.abs(budgetRemaining))}`
                  : `剩余 ¥${formatCents(budgetRemaining)}`}
              </span>
              <span className={isOverBudget ? 'is-over' : ''}>{budgetRatio}%</span>
            </div>
            <div className="ledger-progress-track">
              <div
                className={`ledger-progress-fill ${isOverBudget ? 'is-over' : ''}`}
                style={{ width: `${budgetRatio}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* 筛选条 */}
      <div className="ledger-filter-row" role="tablist" aria-label="流水筛选">
        {(
          [
            ['ALL', '全部'],
            ['EXPENSE', '支出'],
            ['INCOME', '收入'],
            ['TRANSFER', '转账'],
            ['REIMBURSE', '待报销'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`mini-chip ${filterMode === key ? 'is-active' : ''}`}
            onClick={() => setFilterMode(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 按天分组的流水列表 */}
      {groupedDays.length === 0 ? (
        <div className="empty-state">
          <Sparkles size={28} style={{ color: 'var(--accent-indigo)' }} />
          <h3>本月暂无匹配流水</h3>
          <p>点击右下角「记一笔」，试试输入「午饭28微信」极速入账。</p>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="btn-primary" onClick={onOpenQuickRecord}>
              立即记一笔
            </button>
          </div>
        </div>
      ) : (
        <div className="ledger-day-groups">
          {groupedDays.map((group) => (
            <section key={group.date} className="ledger-day-group">
              <header className="ledger-day-header">
                <span>{formatLedgerDateGroup(group.date, todayStr)}</span>
                <span className="ledger-day-totals">
                  {group.expenseCents > 0 && <span>支 ¥{formatCents(group.expenseCents)}</span>}
                  {group.incomeCents > 0 && <span>收 ¥{formatCents(group.incomeCents)}</span>}
                </span>
              </header>

              <div className="ledger-tx-list">
                {group.items.map((tx) => {
                  const cat = tx.categoryId ? categoriesById.get(tx.categoryId) : null;
                  const parentCat = cat?.parentId ? categoriesById.get(cat.parentId) : null;
                  const account = accountsById.get(tx.accountId);
                  const targetAccount = tx.targetAccountId ? accountsById.get(tx.targetAccountId) : null;

                  const title =
                    tx.type === 'TRANSFER'
                      ? `${account?.name ?? '账户'} → ${targetAccount?.name ?? '账户'}`
                      : cat
                        ? parentCat
                          ? `${parentCat.name} · ${cat.name}`
                          : cat.name
                        : '未分类';

                  const subText = [
                    tx.note || tx.merchant,
                    tx.type !== 'TRANSFER' ? account?.name : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <div
                      key={tx.id}
                      className="ledger-tx-row"
                      role="button"
                      tabIndex={0}
                      onClick={() => onEditTransaction(tx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onEditTransaction(tx);
                        }
                      }}
                    >
                      {tx.type === 'TRANSFER' ? (
                        <span className="ledger-icon-badge is-transfer" aria-hidden="true">
                          <ArrowRightLeft size={16} />
                        </span>
                      ) : (
                        <CategoryBadge
                          icon={cat?.icon ?? 'tag'}
                          color={cat?.color ?? '#34509e'}
                        />
                      )}

                      <div className="ledger-tx-main">
                        <div className="ledger-tx-title-line">
                          <span className="ledger-tx-title">{title}</span>
                          {tx.reimburseStatus === 'PENDING' && (
                            <span className="meta-pill is-myday">待报销</span>
                          )}
                          {tx.reimburseStatus === 'DONE' && (
                            <span className="meta-pill">已报销</span>
                          )}
                          {tx.tags.map((tag) => (
                            <span key={tag} className="meta-pill">
                              #{tag}
                            </span>
                          ))}
                        </div>
                        {subText && <div className="ledger-tx-sub">{subText}</div>}
                      </div>

                      <div className="ledger-tx-right">
                        <span
                          className={`ledger-tx-amount ${
                            tx.type === 'EXPENSE'
                              ? 'is-expense'
                              : tx.type === 'INCOME'
                                ? 'is-income'
                                : 'is-transfer'
                          }`}
                        >
                          {tx.type === 'EXPENSE' ? '-' : tx.type === 'INCOME' ? '+' : ''}
                          ¥{formatCents(tx.amountCents)}
                        </span>
                        <button
                          type="button"
                          className="icon-btn ledger-tx-delete"
                          title="删除流水"
                          aria-label="删除流水"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onDeleteTransaction(tx.id);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
