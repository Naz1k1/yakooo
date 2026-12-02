import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRightLeft, Check, Delete, Plus, Sparkles, X } from 'lucide-react';
import { evaluateMoneyExpression, formatCents } from '../../domain/ledgerFormat';
import { parseQuickEntry } from '../../domain/ledgerParser';
import type {
  LedgerAccount,
  LedgerCategory,
  LedgerCategoryKind,
  LedgerTransaction,
  LedgerTxType,
  ReimburseStatus,
  SaveTransactionPayload,
} from '../../types/ledger';
import { CategoryBadge } from './CategoryBadge';

interface QuickRecordSheetProps {
  isOpen: boolean;
  bookId: number;
  accounts: LedgerAccount[];
  categories: LedgerCategory[];
  todayStr: string;
  editingTx: LedgerTransaction | null;
  onClose: () => void;
  onSave: (payload: SaveTransactionPayload, editingId?: number | null) => Promise<void>;
  onCreateCategory: (payload: { parentId?: number | null; kind: LedgerCategoryKind; name: string }) => Promise<void>;
}

const KEYPAD_ROWS = [
  ['1', '2', '3', '+'],
  ['4', '5', '6', '-'],
  ['7', '8', '9', '⌫'],
  ['.', '0', 'C'],
] as const;

export function QuickRecordSheet({
  isOpen,
  bookId,
  accounts,
  categories,
  todayStr,
  editingTx,
  onClose,
  onSave,
  onCreateCategory,
}: QuickRecordSheetProps) {
  const [quickText, setQuickText] = useState('');
  const [txType, setTxType] = useState<LedgerTxType>('EXPENSE');
  const [amountExpr, setAmountExpr] = useState('');
  const [selectedParentId, setSelectedParentId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number>(accounts[0]?.id ?? 1);
  const [targetAccountId, setTargetAccountId] = useState<number>(accounts[1]?.id ?? accounts[0]?.id ?? 1);
  const [occurredDate, setOccurredDate] = useState(todayStr);
  const [note, setNote] = useState('');
  const [merchant, setMerchant] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [reimburseStatus, setReimburseStatus] = useState<ReimburseStatus>('NONE');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [showNewCat, setShowNewCat] = useState(false);

  const categoriesById = useMemo(() => {
    const map = new Map<number, LedgerCategory>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const parentCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.parentId === null && c.kind === (txType === 'INCOME' ? 'INCOME' : 'EXPENSE'),
      ),
    [categories, txType],
  );

  const childCategories = useMemo(() => {
    if (!selectedParentId) {
      return [];
    }
    return categories.filter((c) => c.parentId === selectedParentId);
  }, [categories, selectedParentId]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setError(null);
    setQuickText('');
    setShowNewCat(false);
    setNewCatName('');

    if (editingTx) {
      setTxType(editingTx.type);
      setAmountExpr((editingTx.amountCents / 100).toFixed(2).replace(/\.00$/, ''));
      setAccountId(editingTx.accountId);
      setTargetAccountId(editingTx.targetAccountId ?? accounts.find((a) => a.id !== editingTx.accountId)?.id ?? editingTx.accountId);
      setOccurredDate(editingTx.occurredDate);
      setNote(editingTx.note ?? '');
      setMerchant(editingTx.merchant ?? '');
      setTagsText(editingTx.tags.join(' '));
      setReimburseStatus(editingTx.reimburseStatus);

      if (editingTx.categoryId) {
        const cat = categoriesById.get(editingTx.categoryId);
        setCategoryId(editingTx.categoryId);
        setSelectedParentId(cat?.parentId ?? cat?.id ?? null);
      } else {
        setCategoryId(null);
        setSelectedParentId(null);
      }
      return;
    }

    setTxType('EXPENSE');
    setAmountExpr('');
    setAccountId(accounts[0]?.id ?? 1);
    setTargetAccountId(accounts[1]?.id ?? accounts[0]?.id ?? 1);
    setOccurredDate(todayStr);
    setNote('');
    setMerchant('');
    setTagsText('');
    setReimburseStatus('NONE');

    const firstParent = categories.find((c) => c.parentId === null && c.kind === 'EXPENSE');
    const firstChild = firstParent ? categories.find((c) => c.parentId === firstParent.id) : null;
    setSelectedParentId(firstParent?.id ?? null);
    setCategoryId(firstChild?.id ?? firstParent?.id ?? null);
  }, [accounts, categories, categoriesById, editingTx, isOpen, todayStr]);

  const liveParsed = useMemo(() => {
    if (!quickText.trim()) {
      return null;
    }
    return parseQuickEntry(quickText, accounts, categories, todayStr);
  }, [accounts, categories, quickText, todayStr]);

  if (!isOpen) {
    return null;
  }

  const computedCents = evaluateMoneyExpression(amountExpr);

  const handleSelectType = (nextType: LedgerTxType) => {
    setTxType(nextType);
    setError(null);
    if (nextType === 'TRANSFER') {
      if (targetAccountId === accountId) {
        const other = accounts.find((a) => a.id !== accountId);
        if (other) {
          setTargetAccountId(other.id);
        }
      }
      return;
    }
    const kind: LedgerCategoryKind = nextType === 'INCOME' ? 'INCOME' : 'EXPENSE';
    const firstParent = categories.find((c) => c.parentId === null && c.kind === kind);
    const firstChild = firstParent ? categories.find((c) => c.parentId === firstParent.id) : null;
    setSelectedParentId(firstParent?.id ?? null);
    setCategoryId(firstChild?.id ?? firstParent?.id ?? null);
  };

  const handleSelectParent = (parent: LedgerCategory) => {
    setSelectedParentId(parent.id);
    const children = categories.filter((c) => c.parentId === parent.id);
    setCategoryId(children[0]?.id ?? parent.id);
  };

  const applyParsedToForm = () => {
    if (!liveParsed) {
      return;
    }
    setTxType(liveParsed.type);
    if (liveParsed.amountCents !== null) {
      setAmountExpr((liveParsed.amountCents / 100).toFixed(2).replace(/\.00$/, ''));
    }
    if (liveParsed.accountId) {
      setAccountId(liveParsed.accountId);
    }
    if (liveParsed.targetAccountId) {
      setTargetAccountId(liveParsed.targetAccountId);
    }
    if (liveParsed.categoryId) {
      const cat = categoriesById.get(liveParsed.categoryId);
      setSelectedParentId(cat?.parentId ?? cat?.id ?? null);
      setCategoryId(liveParsed.categoryId);
    }
    setOccurredDate(liveParsed.occurredDate);
    setNote(liveParsed.note);
    setTagsText(liveParsed.tags.join(' '));
    setReimburseStatus(liveParsed.reimburseStatus);
    setError(null);
  };

  const handleQuickInstantSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!liveParsed || liveParsed.amountCents === null || liveParsed.amountCents <= 0) {
      applyParsedToForm();
      setError('未识别到有效金额，请补充数字（例如：午饭28微信）');
      return;
    }
    if (!liveParsed.accountId) {
      setError('请先创建一个账户');
      return;
    }
    if (liveParsed.type === 'TRANSFER' && (!liveParsed.targetAccountId || liveParsed.targetAccountId === liveParsed.accountId)) {
      applyParsedToForm();
      setError('请确认转出与转入账户');
      return;
    }
    if (liveParsed.type !== 'TRANSFER' && !liveParsed.categoryId) {
      applyParsedToForm();
      setError('请选择分类');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        bookId,
        type: liveParsed.type,
        amountCents: liveParsed.amountCents,
        feeCents: 0,
        categoryId: liveParsed.type === 'TRANSFER' ? null : liveParsed.categoryId,
        accountId: liveParsed.accountId,
        targetAccountId: liveParsed.type === 'TRANSFER' ? liveParsed.targetAccountId : null,
        occurredDate: liveParsed.occurredDate,
        note: liveParsed.note || null,
        tags: liveParsed.tags,
        reimburseStatus: liveParsed.reimburseStatus,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleKeypadPress = (key: string) => {
    setError(null);
    if (key === 'C') {
      setAmountExpr('');
      return;
    }
    if (key === '⌫') {
      setAmountExpr((prev) => prev.slice(0, -1));
      return;
    }
    if ((key === '+' || key === '-') && (!amountExpr || /[+-]$/.test(amountExpr))) {
      return;
    }
    if (key === '.') {
      const lastNum = amountExpr.split(/[+-]/).pop() ?? '';
      if (lastNum.includes('.')) {
        return;
      }
      setAmountExpr((prev) => (lastNum === '' ? `${prev}0.` : `${prev}.`));
      return;
    }
    setAmountExpr((prev) => (prev.length >= 18 ? prev : `${prev}${key}`));
  };

  const submitForm = async (keepOpen: boolean) => {
    const cents = evaluateMoneyExpression(amountExpr);
    if (cents === null || cents <= 0) {
      setError('请输入大于 0 的金额');
      return;
    }
    if (txType === 'TRANSFER' && accountId === targetAccountId) {
      setError('转出账户和转入账户不能相同');
      return;
    }
    if (txType !== 'TRANSFER' && !categoryId) {
      setError('请选择一个分类');
      return;
    }

    const tags = tagsText
      .split(/[\s,，#]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          bookId,
          type: txType,
          amountCents: cents,
          feeCents: 0,
          categoryId: txType === 'TRANSFER' ? null : categoryId,
          accountId,
          targetAccountId: txType === 'TRANSFER' ? targetAccountId : null,
          occurredDate,
          merchant: merchant.trim() || null,
          note: note.trim() || null,
          tags,
          reimburseStatus: txType === 'EXPENSE' ? reimburseStatus : 'NONE',
        },
        editingTx?.id ?? null,
      );
      if (keepOpen) {
        setAmountExpr('');
        setNote('');
        setMerchant('');
        setTagsText('');
        setQuickText('');
        setReimburseStatus('NONE');
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) {
      return;
    }
    await onCreateCategory({
      parentId: selectedParentId,
      kind: txType === 'INCOME' ? 'INCOME' : 'EXPENSE',
      name: trimmed,
    });
    setNewCatName('');
    setShowNewCat(false);
  };

  const parsedCategoryName = liveParsed?.categoryId ? categoriesById.get(liveParsed.categoryId)?.name : null;
  const parsedAccountName = liveParsed?.accountId ? accounts.find((a) => a.id === liveParsed.accountId)?.name : null;

  return (
    <div className="modal-backdrop ledger-sheet-backdrop" onClick={onClose}>
      <div
        className="ledger-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={editingTx ? '编辑账单' : '极速记账'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ledger-sheet-header">
          <div className="segmented-status ledger-type-tabs">
            <button
              type="button"
              className={`segment-btn ${txType === 'EXPENSE' ? 'is-active' : ''}`}
              onClick={() => handleSelectType('EXPENSE')}
            >
              支出
            </button>
            <button
              type="button"
              className={`segment-btn ${txType === 'INCOME' ? 'is-active' : ''}`}
              onClick={() => handleSelectType('INCOME')}
            >
              收入
            </button>
            <button
              type="button"
              className={`segment-btn ${txType === 'TRANSFER' ? 'is-active' : ''}`}
              onClick={() => handleSelectType('TRANSFER')}
            >
              转账
            </button>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭记账面板">
            <X size={18} />
          </button>
        </div>

        {/* 一木特色：一句话极速记账 */}
        {!editingTx && (
          <form className="quick-sentence-box" onSubmit={(e) => void handleQuickInstantSave(e)}>
            <div className="quick-sentence-input-row">
              <Sparkles size={15} className="quick-sentence-icon" />
              <input
                type="text"
                className="quick-sentence-input"
                placeholder="一句话记账：如 午饭黄焖鸡28微信 / 昨天打车35支付宝"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                aria-label="一句话记账"
              />
              {liveParsed && (
                <button
                  type="button"
                  className="btn-secondary quick-parse-fill-btn"
                  onClick={applyParsedToForm}
                >
                  填入
                </button>
              )}
              <button
                type="submit"
                className="btn-primary quick-parse-submit-btn"
                disabled={saving || !quickText.trim()}
              >
                秒记
              </button>
            </div>
            {liveParsed && (
              <div className="quick-sentence-preview">
                <span className="meta-pill">
                  {liveParsed.type === 'EXPENSE' ? '支出' : liveParsed.type === 'INCOME' ? '收入' : '转账'}
                </span>
                <span className="meta-pill is-myday">
                  {liveParsed.amountCents !== null ? `¥${formatCents(liveParsed.amountCents)}` : '待补金额'}
                </span>
                {parsedCategoryName && <span className="meta-pill">{parsedCategoryName}</span>}
                {parsedAccountName && <span className="meta-pill">{parsedAccountName}</span>}
                <span className="meta-pill">{liveParsed.occurredDate}</span>
                {liveParsed.note && <span className="meta-pill">备注：{liveParsed.note}</span>}
              </div>
            )}
          </form>
        )}

        <div className="ledger-sheet-body">
          {/* 金额显示区 */}
          <div className="amount-display-card">
            <div className="amount-currency">¥</div>
            <input
              type="text"
              inputMode="decimal"
              className="amount-display-input"
              placeholder="0.00"
              value={amountExpr}
              onChange={(e) => setAmountExpr(e.target.value)}
              aria-label="金额输入"
            />
            {amountExpr && /[+-]/.test(amountExpr) && computedCents !== null && (
              <span className="amount-eval-hint">= ¥{formatCents(computedCents)}</span>
            )}
          </div>

          {/* 分类选择（支出/收入）或转入转出账户（转账） */}
          {txType === 'TRANSFER' ? (
            <div className="transfer-accounts-box">
              <div className="transfer-account-col">
                <div className="field-label">转出账户</div>
                <div className="chip-scroll">
                  {accounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      className={`mini-chip ${accountId === acc.id ? 'is-active' : ''}`}
                      onClick={() => setAccountId(acc.id)}
                    >
                      {acc.name}
                    </button>
                  ))}
                </div>
              </div>
              <ArrowRightLeft size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <div className="transfer-account-col">
                <div className="field-label">转入账户</div>
                <div className="chip-scroll">
                  {accounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      className={`mini-chip ${targetAccountId === acc.id ? 'is-active' : ''}`}
                      onClick={() => setTargetAccountId(acc.id)}
                    >
                      {acc.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="category-picker-section">
              <div className="category-parent-grid">
                {parentCategories.map((cat) => {
                  const isSelected = selectedParentId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className={`category-tile ${isSelected ? 'is-active' : ''}`}
                      onClick={() => handleSelectParent(cat)}
                    >
                      <CategoryBadge icon={cat.icon} color={cat.color} size={16} />
                      <span>{cat.name}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="category-tile is-add"
                  onClick={() => setShowNewCat((v) => !v)}
                >
                  <Plus size={16} />
                  <span>新分类</span>
                </button>
              </div>

              {childCategories.length > 0 && (
                <div className="category-child-row">
                  {childCategories.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      className={`mini-chip ${categoryId === child.id ? 'is-active' : ''}`}
                      onClick={() => setCategoryId(child.id)}
                    >
                      {child.name}
                    </button>
                  ))}
                </div>
              )}

              {showNewCat && (
                <form className="inline-add-cat" onSubmit={(e) => void handleAddCategory(e)}>
                  <input
                    type="text"
                    className="modal-input"
                    placeholder={selectedParentId ? '新增子分类名称…' : '新增一级分类名称…'}
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                  />
                  <button type="submit" className="btn-primary">
                    添加
                  </button>
                </form>
              )}
            </div>
          )}

          {/* 账户 + 日期 + 报销 + 备注 */}
          <div className="ledger-meta-form">
            {txType !== 'TRANSFER' && (
              <div className="chip-scroll">
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    className={`mini-chip ${accountId === acc.id ? 'is-active' : ''}`}
                    onClick={() => setAccountId(acc.id)}
                  >
                    {acc.name}
                  </button>
                ))}
              </div>
            )}

            <div className="ledger-meta-row">
              <input
                type="date"
                className="mini-date"
                value={occurredDate}
                onChange={(e) => setOccurredDate(e.target.value)}
                aria-label="记账日期"
              />
              {txType === 'EXPENSE' && (
                <button
                  type="button"
                  className={`mini-chip ${reimburseStatus !== 'NONE' ? 'is-gold' : ''}`}
                  onClick={() =>
                    setReimburseStatus((prev) =>
                      prev === 'NONE' ? 'PENDING' : prev === 'PENDING' ? 'DONE' : 'NONE',
                    )
                  }
                >
                  {reimburseStatus === 'NONE'
                    ? '报销：无'
                    : reimburseStatus === 'PENDING'
                      ? '待报销'
                      : '已报销'}
                </button>
              )}
              <input
                type="text"
                className="ledger-inline-input"
                placeholder="备注 / 商家…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-label="账单备注"
              />
              <input
                type="text"
                className="ledger-inline-input is-short"
                placeholder="#标签"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                aria-label="账单标签"
              />
            </div>
          </div>

          {error && <div className="ledger-form-error">{error}</div>}
        </div>

        {/* 移动端拇指友好计算器小键盘 */}
        <div className="ledger-keypad">
          <div className="keypad-grid">
            {KEYPAD_ROWS.flat().map((key) => (
              <button
                key={key}
                type="button"
                className={`keypad-btn ${key === '+' || key === '-' ? 'is-op' : ''}`}
                onClick={() => handleKeypadPress(key)}
              >
                {key === '⌫' ? <Delete size={17} /> : key}
              </button>
            ))}
          </div>
          <div className="keypad-actions">
            {!editingTx && (
              <button
                type="button"
                className="btn-secondary keypad-action-btn"
                disabled={saving}
                onClick={() => void submitForm(true)}
              >
                再记一笔
              </button>
            )}
            <button
              type="button"
              className="btn-primary keypad-action-btn is-submit"
              disabled={saving}
              onClick={() => void submitForm(false)}
            >
              <Check size={16} />
              <span>{saving ? '保存中…' : editingTx ? '保存修改' : '完成'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
