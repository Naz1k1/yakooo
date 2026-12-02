import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import {
  exportTransactionsCsv,
  formatCents,
  formatMonthTitle,
  getDaysInMonth,
  parseYuanToCents,
} from '../../domain/ledgerFormat';
import type {
  LedgerAccount,
  LedgerCategory,
  LedgerMonthSummary,
  LedgerTransaction,
} from '../../types/ledger';
import { CategoryBadge } from './CategoryBadge';

interface BudgetStatsViewProps {
  monthKey: string;
  todayStr: string;
  transactions: LedgerTransaction[];
  summary: LedgerMonthSummary;
  categoriesById: Map<number, LedgerCategory>;
  accountsById: Map<number, LedgerAccount>;
  onSaveBudget: (amountCents: number, scopeMonthKey: string) => Promise<void>;
}

export function BudgetStatsView({
  monthKey,
  todayStr,
  transactions,
  summary,
  categoriesById,
  accountsById,
  onSaveBudget,
}: BudgetStatsViewProps) {
  const [budgetInput, setBudgetInput] = useState(
    summary.budgetCents > 0 ? String(Math.round(summary.budgetCents / 100)) : '5000',
  );
  const [statKind, setStatKind] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [savingBudget, setSavingBudget] = useState(false);

  useEffect(() => {
    setBudgetInput(summary.budgetCents > 0 ? (summary.budgetCents / 100).toFixed(2).replace(/\.00$/, '') : '5000');
  }, [summary.budgetCents]);

  const totalDays = getDaysInMonth(monthKey);
  const remainingDays = useMemo(() => {
    const currentMonth = todayStr.slice(0, 7);
    if (monthKey === currentMonth) {
      const todayDay = Number(todayStr.slice(8, 10));
      return Math.max(1, totalDays - todayDay + 1);
    }
    return totalDays;
  }, [monthKey, todayStr, totalDays]);

  const categoryBreakdown = useMemo(() => {
    const bucket = new Map<number, { parent: LedgerCategory; amountCents: number; count: number }>();
    let total = 0;

    for (const tx of transactions) {
      if (tx.type !== statKind) {
        continue;
      }
      total += tx.amountCents;
      const cat = tx.categoryId ? categoriesById.get(tx.categoryId) : null;
      const parent = cat?.parentId ? (categoriesById.get(cat.parentId) ?? cat) : cat;
      if (!parent) {
        continue;
      }
      const existing = bucket.get(parent.id);
      if (existing) {
        existing.amountCents += tx.amountCents;
        existing.count += 1;
      } else {
        bucket.set(parent.id, { parent, amountCents: tx.amountCents, count: 1 });
      }
    }

    const list = Array.from(bucket.values()).sort((a, b) => b.amountCents - a.amountCents);
    return { list, total };
  }, [categoriesById, statKind, transactions]);

  const dailyBars = useMemo(() => {
    const days = Array.from({ length: totalDays }, (_, idx) => ({
      day: idx + 1,
      amountCents: 0,
    }));
    for (const tx of transactions) {
      if (tx.type !== statKind) {
        continue;
      }
      const dayNum = Number(tx.occurredDate.slice(8, 10));
      if (dayNum >= 1 && dayNum <= totalDays) {
        days[dayNum - 1].amountCents += tx.amountCents;
      }
    }
    const maxCents = Math.max(1, ...days.map((d) => d.amountCents));
    return { days, maxCents };
  }, [statKind, totalDays, transactions]);

  const handleSaveBudget = async (e: FormEvent, scopeMonthKey: string) => {
    e.preventDefault();
    const cents = parseYuanToCents(budgetInput);
    if (cents === null || cents < 0) {
      return;
    }
    setSavingBudget(true);
    try {
      await onSaveBudget(cents, scopeMonthKey);
    } finally {
      setSavingBudget(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsCsv(transactions, categoriesById, accountsById);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `yakooo-ledger-${monthKey}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const remainingBudget = summary.budgetCents - summary.expenseCents;
  const dailyAllowance = remainingBudget > 0 ? Math.floor(remainingBudget / remainingDays) : 0;

  return (
    <div className="ledger-view-stack">
      {/* 月预算设置卡 */}
      <section className="ledger-panel-card" aria-label="月度预算">
        <div className="ledger-section-bar">
          <div>
            <h2 className="group-heading" style={{ margin: 0 }}>{formatMonthTitle(monthKey)}预算控制</h2>
            <p className="ledger-muted-desc">
              {summary.budgetCents > 0
                ? remainingBudget >= 0
                  ? `剩余可用 ¥${formatCents(remainingBudget)} · 未来 ${remainingDays} 天日均可用 ¥${formatCents(dailyAllowance)}`
                  : `已超出预算 ¥${formatCents(Math.abs(remainingBudget))}`
                : '尚未设置预算上限'}
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={handleExportCsv}>
            <Download size={14} />
            <span>导出 CSV</span>
          </button>
        </div>

        <form className="ledger-budget-form" onSubmit={(e) => void handleSaveBudget(e, monthKey)}>
          <input
            type="text"
            inputMode="decimal"
            className="modal-input"
            value={budgetInput}
            onChange={(e) => setBudgetInput(e.target.value)}
            placeholder="输入月预算金额（元）"
            aria-label="月预算金额"
          />
          <button type="submit" className="btn-primary" disabled={savingBudget}>
            保存本月预算
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={savingBudget}
            onClick={(e) => void handleSaveBudget(e, 'DEFAULT')}
          >
            设为默认月预算
          </button>
        </form>
      </section>

      {/* 收支切换 */}
      <div className="ledger-section-bar">
        <div className="segmented-status" style={{ width: 180 }}>
          <button
            type="button"
            className={`segment-btn ${statKind === 'EXPENSE' ? 'is-active' : ''}`}
            onClick={() => setStatKind('EXPENSE')}
          >
            支出统计
          </button>
          <button
            type="button"
            className={`segment-btn ${statKind === 'INCOME' ? 'is-active' : ''}`}
            onClick={() => setStatKind('INCOME')}
          >
            收入统计
          </button>
        </div>
        <div className="ledger-stat-total">
          合计：<strong>¥{formatCents(categoryBreakdown.total)}</strong>
        </div>
      </div>

      {/* 每日柱状趋势图 */}
      <section className="ledger-panel-card" aria-label="每日收支趋势">
        <h3 className="group-heading" style={{ marginBottom: 12 }}>
          每日{statKind === 'EXPENSE' ? '支出' : '收入'}走势
        </h3>
        <div className="ledger-bar-chart" role="img" aria-label="本月每日柱状图">
          {dailyBars.days.map((item) => {
            const pct = item.amountCents > 0 ? Math.max(8, Math.round((item.amountCents / dailyBars.maxCents) * 100)) : 0;
            return (
              <div
                key={item.day}
                className="ledger-bar-col"
                title={`${monthKey}-${String(item.day).padStart(2, '0')}：¥${formatCents(item.amountCents)}`}
              >
                <div className="ledger-bar-track">
                  <div
                    className={`ledger-bar-fill ${statKind === 'INCOME' ? 'is-income' : ''}`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="ledger-bar-label">{item.day % 5 === 1 || item.day === totalDays ? item.day : ''}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 一级分类占比排行 */}
      <section className="ledger-panel-card" aria-label="分类排行">
        <h3 className="group-heading" style={{ marginBottom: 12 }}>
          分类排行
        </h3>
        {categoryBreakdown.list.length === 0 ? (
          <p className="ledger-muted-desc">本月暂无此类记录。</p>
        ) : (
          <div className="ledger-rank-list">
            {categoryBreakdown.list.map(({ parent, amountCents, count }) => {
              const pct = categoryBreakdown.total > 0
                ? Math.round((amountCents / categoryBreakdown.total) * 100)
                : 0;
              return (
                <div key={parent.id} className="ledger-rank-item">
                  <CategoryBadge icon={parent.icon} color={parent.color} />
                  <div className="ledger-rank-main">
                    <div className="ledger-rank-head">
                      <span>
                        {parent.name} <small className="ledger-rank-count">({count}笔)</small>
                      </span>
                      <span className="ledger-rank-amount">
                        ¥{formatCents(amountCents)} · {pct}%
                      </span>
                    </div>
                    <div className="ledger-progress-track">
                      <div
                        className="ledger-progress-fill"
                        style={{ width: `${pct}%`, backgroundColor: parent.color }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
