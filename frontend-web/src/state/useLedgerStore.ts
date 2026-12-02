import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createLedgerAccount,
  createLedgerBook,
  createLedgerCategory,
  createLedgerTransaction,
  deleteLedgerAccount,
  deleteLedgerTransaction,
  fetchLedgerBootstrap,
  fetchLedgerTransactions,
  updateLedgerAccount,
  updateLedgerTransaction,
  upsertLedgerBudget,
} from '../api/ledgerClient';
import { createOperationId } from '../api/syncClient';
import { createInitialLocalLedgerState, type LocalLedgerState } from '../data/ledgerDemo';
import { DEFAULT_ZONE_ID, getTodayString } from '../domain/plannerDates';
import type {
  LedgerAccount,
  LedgerAccountType,
  LedgerBook,
  LedgerBudget,
  LedgerCategory,
  LedgerCategoryKind,
  LedgerMonthSummary,
  LedgerTransaction,
  SaveTransactionPayload,
} from '../types/ledger';
import type { ConnectionMode } from '../types/planner';

const LOCAL_LEDGER_KEY = 'yakooo.ledger.local.v1';

function loadLocalLedgerState(todayStr: string): LocalLedgerState {
  try {
    const raw = localStorage.getItem(LOCAL_LEDGER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalLedgerState;
      if (parsed && Array.isArray(parsed.books) && Array.isArray(parsed.accounts) && Array.isArray(parsed.categories)) {
        return parsed;
      }
    }
  } catch {
    // 忽略损坏的本地缓存
  }
  const initial = createInitialLocalLedgerState(todayStr);
  saveLocalLedgerState(initial);
  return initial;
}

function saveLocalLedgerState(state: LocalLedgerState): void {
  try {
    localStorage.setItem(LOCAL_LEDGER_KEY, JSON.stringify(state));
  } catch {
    // 忽略存储受限情况
  }
}

function applyTxBalanceToAccounts(
  accounts: LedgerAccount[],
  tx: Pick<LedgerTransaction, 'type' | 'amountCents' | 'feeCents' | 'accountId' | 'targetAccountId'>,
  sign: 1 | -1,
): LedgerAccount[] {
  const fee = tx.feeCents ?? 0;
  return accounts.map((acc) => {
    let delta = 0;
    if (tx.type === 'EXPENSE' && acc.id === tx.accountId) {
      delta = sign * -(tx.amountCents + fee);
    } else if (tx.type === 'INCOME' && acc.id === tx.accountId) {
      delta = sign * (tx.amountCents - fee);
    } else if (tx.type === 'TRANSFER') {
      if (acc.id === tx.accountId) {
        delta = sign * -(tx.amountCents + fee);
      } else if (tx.targetAccountId && acc.id === tx.targetAccountId) {
        delta = sign * tx.amountCents;
      }
    }
    return delta === 0 ? acc : { ...acc, balanceCents: acc.balanceCents + delta };
  });
}

export interface UseLedgerStoreOptions {
  backendUrl: string;
  connectionMode: ConnectionMode;
  onNotify: (text: string, kind?: 'info' | 'error' | 'success') => void;
}

/**
 * 记账模块状态管理：
 * - 连接后端时直连 Spring Boot + MySQL 持久化；
 * - 离线/演示模式下自动持久化到浏览器 localStorage，支持手机端无网记账。
 */
export function useLedgerStore({ backendUrl, connectionMode, onNotify }: UseLedgerStoreOptions) {
  const todayStr = getTodayString(DEFAULT_ZONE_ID);
  const initialMonth = todayStr.slice(0, 7);

  const [books, setBooks] = useState<LedgerBook[]>([]);
  const [accounts, setAccounts] = useState<LedgerAccount[]>([]);
  const [categories, setCategories] = useState<LedgerCategory[]>([]);
  const [budgets, setBudgets] = useState<LedgerBudget[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [activeBookId, setActiveBookId] = useState<number>(1);
  const [activeMonth, setActiveMonth] = useState<string>(initialMonth);
  const [loading, setLoading] = useState(false);
  const [isLocalMode, setIsLocalMode] = useState(false);

  const localStateRef = useRef<LocalLedgerState | null>(null);
  const activeBookIdRef = useRef(activeBookId);
  activeBookIdRef.current = activeBookId;
  const activeMonthRef = useRef(activeMonth);
  activeMonthRef.current = activeMonth;

  const hydrateFromLocal = useCallback((bookId?: number, monthKey?: string) => {
    const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
    localStateRef.current = local;
    saveLocalLedgerState(local);

    const targetBookId = bookId ?? local.books[0]?.id ?? 1;
    const targetMonth = monthKey ?? activeMonthRef.current;

    setBooks(local.books);
    setAccounts(local.accounts);
    setCategories(local.categories);
    setBudgets(local.budgets);
    setActiveBookId(targetBookId);
    setTransactions(
      local.transactions
        .filter((tx) => tx.bookId === targetBookId && tx.occurredDate.startsWith(targetMonth))
        .sort((a, b) => (b.occurredDate !== a.occurredDate
          ? b.occurredDate.localeCompare(a.occurredDate)
          : b.occurredAt.localeCompare(a.occurredAt) || b.id - a.id)),
    );
    setIsLocalMode(true);
  }, [todayStr]);

  const loadRemote = useCallback(async (bookId?: number, monthKey?: string) => {
    setLoading(true);
    try {
      const boot = await fetchLedgerBootstrap(backendUrl);
      if (!boot || !Array.isArray(boot.books) || !Array.isArray(boot.accounts) || !Array.isArray(boot.categories)) {
        throw new Error('记账服务响应格式异常');
      }
      const resolvedBookId =
        bookId && boot.books.some((b) => b.id === bookId)
          ? bookId
          : (boot.books[0]?.id ?? 1);
      const resolvedMonth = monthKey ?? activeMonthRef.current;
      const page = await fetchLedgerTransactions(resolvedBookId, resolvedMonth, backendUrl);

      setBooks(boot.books);
      setAccounts(boot.accounts);
      setCategories(boot.categories);
      setBudgets(boot.budgets);
      setActiveBookId(resolvedBookId);
      setTransactions(page.transactions);
      setIsLocalMode(false);
    } catch (err) {
      // 后端尚未就绪或离线时自动切换本地持久记账模式
      hydrateFromLocal(bookId, monthKey);
      if (connectionMode === 'connected') {
        const msg = err instanceof Error ? err.message : '加载记账数据失败';
        onNotify(`${msg}，已切换本地离线记账`, 'info');
      }
    } finally {
      setLoading(false);
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, onNotify]);

  useEffect(() => {
    if (connectionMode === 'connected') {
      void loadRemote(activeBookIdRef.current, activeMonthRef.current);
    } else if (connectionMode === 'offline' || connectionMode === 'demo') {
      hydrateFromLocal(activeBookIdRef.current, activeMonthRef.current);
    }
  }, [connectionMode, loadRemote, hydrateFromLocal]);

  const switchBook = useCallback(async (bookId: number) => {
    setActiveBookId(bookId);
    if (isLocalMode || connectionMode !== 'connected') {
      hydrateFromLocal(bookId, activeMonthRef.current);
      return;
    }
    setLoading(true);
    try {
      const page = await fetchLedgerTransactions(bookId, activeMonthRef.current, backendUrl);
      setTransactions(page.transactions);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '切换账本失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, onNotify]);

  const switchMonth = useCallback(async (monthKey: string) => {
    setActiveMonth(monthKey);
    if (isLocalMode || connectionMode !== 'connected') {
      hydrateFromLocal(activeBookIdRef.current, monthKey);
      return;
    }
    setLoading(true);
    try {
      const page = await fetchLedgerTransactions(activeBookIdRef.current, monthKey, backendUrl);
      setTransactions(page.transactions);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '切换月份失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, onNotify]);

  const saveTransaction = useCallback(async (payload: SaveTransactionPayload, editingId?: number | null) => {
    if (isLocalMode || connectionMode !== 'connected') {
      const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
      if (editingId) {
        const oldTx = local.transactions.find((t) => t.id === editingId);
        if (!oldTx) {
          return;
        }
        let nextAccounts = applyTxBalanceToAccounts(local.accounts, oldTx, -1);
        const updatedTx: LedgerTransaction = {
          ...oldTx,
          bookId: payload.bookId,
          type: payload.type,
          amountCents: payload.amountCents,
          feeCents: payload.feeCents ?? 0,
          categoryId: payload.type === 'TRANSFER' ? null : payload.categoryId,
          accountId: payload.accountId,
          targetAccountId: payload.type === 'TRANSFER' ? payload.targetAccountId : null,
          occurredDate: payload.occurredDate,
          occurredAt: payload.occurredAt ?? oldTx.occurredAt,
          merchant: payload.merchant ?? null,
          note: payload.note ?? null,
          tags: payload.tags ?? [],
          reimburseStatus: payload.reimburseStatus ?? 'NONE',
        };
        nextAccounts = applyTxBalanceToAccounts(nextAccounts, updatedTx, 1);
        localStateRef.current = {
          ...local,
          accounts: nextAccounts,
          transactions: local.transactions.map((t) => (t.id === editingId ? updatedTx : t)),
        };
      } else {
        const id = local.nextId;
        const created: LedgerTransaction = {
          id,
          operationId: payload.operationId ?? createOperationId(),
          bookId: payload.bookId,
          type: payload.type,
          amountCents: payload.amountCents,
          feeCents: payload.feeCents ?? 0,
          categoryId: payload.type === 'TRANSFER' ? null : payload.categoryId,
          accountId: payload.accountId,
          targetAccountId: payload.type === 'TRANSFER' ? payload.targetAccountId : null,
          occurredDate: payload.occurredDate,
          occurredAt: payload.occurredAt ?? new Date().toISOString(),
          merchant: payload.merchant ?? null,
          note: payload.note ?? null,
          tags: payload.tags ?? [],
          reimburseStatus: payload.reimburseStatus ?? 'NONE',
        };
        localStateRef.current = {
          ...local,
          nextId: id + 1,
          accounts: applyTxBalanceToAccounts(local.accounts, created, 1),
          transactions: [created, ...local.transactions],
        };
      }
      const targetMonth = payload.occurredDate.slice(0, 7);
      setActiveMonth(targetMonth);
      hydrateFromLocal(payload.bookId, targetMonth);
      onNotify(editingId ? '已更新账单（本地保存）' : '已记一笔（本地保存）', 'success');
      return;
    }

    try {
      if (editingId) {
        await updateLedgerTransaction(editingId, payload, backendUrl);
        onNotify('已更新账单', 'success');
      } else {
        await createLedgerTransaction(payload, backendUrl);
        onNotify('已记一笔', 'success');
      }
      const targetMonth = payload.occurredDate.slice(0, 7);
      setActiveMonth(targetMonth);
      await loadRemote(payload.bookId, targetMonth);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存流水失败', 'error');
      throw err;
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, loadRemote, onNotify, todayStr]);

  const removeTransaction = useCallback(async (id: number) => {
    if (isLocalMode || connectionMode !== 'connected') {
      const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
      const target = local.transactions.find((t) => t.id === id);
      if (!target) {
        return;
      }
      localStateRef.current = {
        ...local,
        accounts: applyTxBalanceToAccounts(local.accounts, target, -1),
        transactions: local.transactions.filter((t) => t.id !== id),
      };
      hydrateFromLocal(activeBookIdRef.current, activeMonthRef.current);
      onNotify('已删除流水并还原账户余额', 'info');
      return;
    }

    try {
      await deleteLedgerTransaction(id, backendUrl);
      await loadRemote(activeBookIdRef.current, activeMonthRef.current);
      onNotify('已删除流水并还原账户余额', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '删除流水失败', 'error');
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, loadRemote, onNotify, todayStr]);

  const addBook = useCallback(async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    if (isLocalMode || connectionMode !== 'connected') {
      const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
      const created: LedgerBook = {
        id: local.nextId,
        name: trimmed,
        currency: 'CNY',
        isDefault: false,
        sortOrder: local.books.length,
      };
      localStateRef.current = {
        ...local,
        nextId: local.nextId + 1,
        books: [...local.books, created],
      };
      hydrateFromLocal(created.id, activeMonthRef.current);
      onNotify(`已新建账本「${trimmed}」`, 'success');
      return;
    }

    try {
      const created = await createLedgerBook(trimmed, 'CNY', backendUrl);
      await loadRemote(created.id, activeMonthRef.current);
      onNotify(`已新建账本「${trimmed}」`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '创建账本失败', 'error');
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, loadRemote, onNotify, todayStr]);

  const addAccount = useCallback(async (payload: {
    name: string;
    type: LedgerAccountType;
    balanceCents: number;
    creditLimitCents?: number | null;
    billingDay?: number | null;
    repaymentDay?: number | null;
    includeInNetWorth?: boolean;
  }) => {
    if (isLocalMode || connectionMode !== 'connected') {
      const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
      const created: LedgerAccount = {
        id: local.nextId,
        name: payload.name.trim(),
        type: payload.type,
        balanceCents: payload.balanceCents,
        creditLimitCents: payload.creditLimitCents ?? null,
        billingDay: payload.billingDay ?? null,
        repaymentDay: payload.repaymentDay ?? null,
        includeInNetWorth: payload.includeInNetWorth ?? true,
        icon: payload.type === 'CREDIT' ? 'credit-card' : 'wallet',
        color: '#34509e',
        sortOrder: local.accounts.length + 1,
      };
      localStateRef.current = {
        ...local,
        nextId: local.nextId + 1,
        accounts: [...local.accounts, created],
      };
      hydrateFromLocal(activeBookIdRef.current, activeMonthRef.current);
      onNotify(`已添加账户「${created.name}」`, 'success');
      return;
    }

    try {
      await createLedgerAccount(payload, backendUrl);
      await loadRemote(activeBookIdRef.current, activeMonthRef.current);
      onNotify(`已添加账户「${payload.name}」`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '创建账户失败', 'error');
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, loadRemote, onNotify, todayStr]);

  const adjustAccountBalance = useCallback(async (accountId: number, balanceCents: number) => {
    if (isLocalMode || connectionMode !== 'connected') {
      const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
      localStateRef.current = {
        ...local,
        accounts: local.accounts.map((a) => (a.id === accountId ? { ...a, balanceCents } : a)),
      };
      hydrateFromLocal(activeBookIdRef.current, activeMonthRef.current);
      onNotify('账户余额已校准', 'success');
      return;
    }

    try {
      await updateLedgerAccount(accountId, { balanceCents }, backendUrl);
      await loadRemote(activeBookIdRef.current, activeMonthRef.current);
      onNotify('账户余额已校准', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '校准余额失败', 'error');
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, loadRemote, onNotify, todayStr]);

  const removeAccount = useCallback(async (accountId: number) => {
    if (isLocalMode || connectionMode !== 'connected') {
      const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
      if (local.transactions.some((t) => t.accountId === accountId || t.targetAccountId === accountId)) {
        onNotify('该账户已有记账流水，请先删除关联流水', 'error');
        return;
      }
      localStateRef.current = {
        ...local,
        accounts: local.accounts.filter((a) => a.id !== accountId),
      };
      hydrateFromLocal(activeBookIdRef.current, activeMonthRef.current);
      onNotify('已删除账户', 'info');
      return;
    }

    try {
      await deleteLedgerAccount(accountId, backendUrl);
      await loadRemote(activeBookIdRef.current, activeMonthRef.current);
      onNotify('已删除账户', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '删除账户失败', 'error');
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, loadRemote, onNotify, todayStr]);

  const addCategory = useCallback(async (payload: {
    parentId?: number | null;
    kind: LedgerCategoryKind;
    name: string;
  }) => {
    if (isLocalMode || connectionMode !== 'connected') {
      const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
      const created: LedgerCategory = {
        id: local.nextId,
        parentId: payload.parentId ?? null,
        kind: payload.kind,
        name: payload.name.trim(),
        icon: 'tag',
        color: payload.kind === 'INCOME' ? '#287a56' : '#34509e',
        sortOrder: local.categories.length + 1,
      };
      localStateRef.current = {
        ...local,
        nextId: local.nextId + 1,
        categories: [...local.categories, created],
      };
      hydrateFromLocal(activeBookIdRef.current, activeMonthRef.current);
      onNotify(`已添加分类「${created.name}」`, 'success');
      return;
    }

    try {
      await createLedgerCategory(payload, backendUrl);
      await loadRemote(activeBookIdRef.current, activeMonthRef.current);
      onNotify(`已添加分类「${payload.name}」`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '创建分类失败', 'error');
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, loadRemote, onNotify, todayStr]);

  const saveMonthlyBudget = useCallback(async (amountCents: number, monthKey = activeMonthRef.current) => {
    const bookId = activeBookIdRef.current;
    if (isLocalMode || connectionMode !== 'connected') {
      const local = localStateRef.current ?? loadLocalLedgerState(todayStr);
      const existing = local.budgets.find(
        (b) => b.bookId === bookId && b.monthKey === monthKey && b.categoryId === null,
      );
      const nextBudgets = existing
        ? local.budgets.map((b) => (b.id === existing.id ? { ...b, amountCents } : b))
        : [
            ...local.budgets,
            { id: local.nextId, bookId, categoryId: null, monthKey, amountCents },
          ];
      localStateRef.current = {
        ...local,
        nextId: existing ? local.nextId : local.nextId + 1,
        budgets: nextBudgets,
      };
      hydrateFromLocal(bookId, activeMonthRef.current);
      onNotify('月度预算已更新', 'success');
      return;
    }

    try {
      await upsertLedgerBudget({ bookId, monthKey, categoryId: null, amountCents }, backendUrl);
      await loadRemote(bookId, activeMonthRef.current);
      onNotify('月度预算已更新', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '更新预算失败', 'error');
    }
  }, [backendUrl, connectionMode, hydrateFromLocal, isLocalMode, loadRemote, onNotify, todayStr]);

  const monthSummary = useMemo<LedgerMonthSummary>(() => {
    let expenseCents = 0;
    let incomeCents = 0;
    for (const tx of transactions) {
      if (tx.type === 'EXPENSE') {
        expenseCents += tx.amountCents;
      } else if (tx.type === 'INCOME') {
        incomeCents += tx.amountCents;
      }
    }
    const specific = budgets.find(
      (b) => b.bookId === activeBookId && b.monthKey === activeMonth && b.categoryId === null,
    );
    const fallback = budgets.find(
      (b) => b.bookId === activeBookId && b.monthKey === 'DEFAULT' && b.categoryId === null,
    );
    const budgetCents = specific?.amountCents ?? fallback?.amountCents ?? 0;
    return {
      expenseCents,
      incomeCents,
      netCents: incomeCents - expenseCents,
      budgetCents,
    };
  }, [activeBookId, activeMonth, budgets, transactions]);

  return {
    books,
    accounts,
    categories,
    budgets,
    transactions,
    activeBookId,
    activeMonth,
    monthSummary,
    loading,
    isLocalMode,
    todayStr,
    refresh: () => loadRemote(activeBookIdRef.current, activeMonthRef.current),
    switchBook,
    switchMonth,
    saveTransaction,
    removeTransaction,
    addBook,
    addAccount,
    adjustAccountBalance,
    removeAccount,
    addCategory,
    saveMonthlyBudget,
  };
}
