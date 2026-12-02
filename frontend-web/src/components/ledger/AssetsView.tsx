import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { ACCOUNT_TYPE_LABELS, formatCents, parseYuanToCents } from '../../domain/ledgerFormat';
import type { LedgerAccount, LedgerAccountType } from '../../types/ledger';
import { CategoryBadge } from './CategoryBadge';

interface AssetsViewProps {
  accounts: LedgerAccount[];
  onCreateAccount: (payload: {
    name: string;
    type: LedgerAccountType;
    balanceCents: number;
    creditLimitCents?: number | null;
    billingDay?: number | null;
    repaymentDay?: number | null;
    includeInNetWorth?: boolean;
  }) => Promise<void>;
  onAdjustBalance: (accountId: number, balanceCents: number) => Promise<void>;
  onDeleteAccount: (accountId: number) => Promise<void>;
}

export function AssetsView({
  accounts,
  onCreateAccount,
  onAdjustBalance,
  onDeleteAccount,
}: AssetsViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<LedgerAccountType>('DEBIT');
  const [balanceInput, setBalanceInput] = useState('0');
  const [creditLimitInput, setCreditLimitInput] = useState('20000');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editBalanceInput, setEditBalanceInput] = useState('');

  const netWorthSummary = useMemo(() => {
    let assetsCents = 0;
    let debtCents = 0;
    let netWorthCents = 0;
    for (const acc of accounts) {
      if (!acc.includeInNetWorth) {
        continue;
      }
      netWorthCents += acc.balanceCents;
      if (acc.balanceCents >= 0) {
        assetsCents += acc.balanceCents;
      } else {
        debtCents += Math.abs(acc.balanceCents);
      }
    }
    return { assetsCents, debtCents, netWorthCents };
  }, [accounts]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const balanceCents = parseYuanToCents(balanceInput) ?? 0;
    const creditLimitCents = type === 'CREDIT' ? parseYuanToCents(creditLimitInput) : null;
    await onCreateAccount({
      name: trimmed,
      type,
      balanceCents,
      creditLimitCents,
      includeInNetWorth: true,
    });
    setName('');
    setBalanceInput('0');
    setShowCreate(false);
  };

  const handleSaveBalance = async (e: FormEvent, accountId: number) => {
    e.preventDefault();
    const cents = parseYuanToCents(editBalanceInput);
    if (cents === null) {
      return;
    }
    await onAdjustBalance(accountId, cents);
    setEditingId(null);
  };

  return (
    <div className="ledger-view-stack">
      <section className="ledger-hero-card" aria-label="资产总览">
        <div className="ledger-hero-metrics">
          <div className="ledger-hero-main">
            <span className="ledger-metric-label">净资产</span>
            <strong className="ledger-metric-value">
              {netWorthSummary.netWorthCents < 0 ? '-' : ''}¥{formatCents(Math.abs(netWorthSummary.netWorthCents))}
            </strong>
          </div>
          <div className="ledger-hero-sub-grid">
            <div>
              <span className="ledger-metric-label">总资产</span>
              <div className="ledger-metric-sub is-income">¥{formatCents(netWorthSummary.assetsCents)}</div>
            </div>
            <div>
              <span className="ledger-metric-label">总负债</span>
              <div className="ledger-metric-sub is-expense">¥{formatCents(netWorthSummary.debtCents)}</div>
            </div>
          </div>
        </div>
      </section>

      <div className="ledger-section-bar">
        <h2 className="group-heading" style={{ margin: 0 }}>我的账户（{accounts.length}）</h2>
        <button type="button" className="btn-secondary" onClick={() => setShowCreate((v) => !v)}>
          <Plus size={15} />
          <span>新建账户</span>
        </button>
      </div>

      {showCreate && (
        <form className="ledger-card-form" onSubmit={(e) => void handleCreate(e)}>
          <div className="ledger-card-form-grid">
            <input
              type="text"
              className="modal-input"
              placeholder="账户名称（如：招商银行卡）"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <select
              className="modal-input"
              value={type}
              onChange={(e) => setType(e.target.value as LedgerAccountType)}
            >
              {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              inputMode="decimal"
              className="modal-input"
              placeholder="当前余额（元，负债填负数）"
              value={balanceInput}
              onChange={(e) => setBalanceInput(e.target.value)}
            />
            {type === 'CREDIT' && (
              <input
                type="text"
                inputMode="decimal"
                className="modal-input"
                placeholder="信用额度（元）"
                value={creditLimitInput}
                onChange={(e) => setCreditLimitInput(e.target.value)}
              />
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>
              取消
            </button>
            <button type="submit" className="btn-primary">
              保存账户
            </button>
          </div>
        </form>
      )}

      <div className="ledger-accounts-grid">
        {accounts.map((acc) => {
          const isEditing = editingId === acc.id;
          return (
            <div key={acc.id} className="ledger-account-card">
              <div className="ledger-account-top">
                <div className="ledger-account-title-wrap">
                  <CategoryBadge icon={acc.icon} color={acc.color} />
                  <div>
                    <div className="ledger-account-name">{acc.name}</div>
                    <div className="ledger-account-type">
                      {ACCOUNT_TYPE_LABELS[acc.type]}
                      {acc.type === 'CREDIT' && acc.repaymentDay ? ` · 每月${acc.repaymentDay}日还款` : ''}
                    </div>
                  </div>
                </div>
                <div className="ledger-account-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    title="校准余额"
                    aria-label={`校准 ${acc.name} 余额`}
                    onClick={() => {
                      setEditingId(isEditing ? null : acc.id);
                      setEditBalanceInput((acc.balanceCents / 100).toFixed(2));
                    }}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="删除账户"
                    aria-label={`删除 ${acc.name}`}
                    onClick={() => void onDeleteAccount(acc.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className={`ledger-account-balance ${acc.balanceCents < 0 ? 'is-expense' : ''}`}>
                {acc.balanceCents < 0 ? '-' : ''}¥{formatCents(Math.abs(acc.balanceCents))}
              </div>

              {acc.type === 'CREDIT' && acc.creditLimitCents ? (
                <div className="ledger-account-sub">
                  额度 ¥{formatCents(acc.creditLimitCents)} · 可用 ¥
                  {formatCents(Math.max(0, acc.creditLimitCents + acc.balanceCents))}
                </div>
              ) : null}

              {isEditing && (
                <form className="ledger-balance-adjust" onSubmit={(e) => void handleSaveBalance(e, acc.id)}>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="modal-input"
                    value={editBalanceInput}
                    onChange={(e) => setEditBalanceInput(e.target.value)}
                    aria-label="校准后的余额"
                  />
                  <button type="submit" className="btn-primary">
                    校准
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
