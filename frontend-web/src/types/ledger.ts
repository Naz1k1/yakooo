/** 功能箱顶级模块标识：任务手帐 或 记账本。 */
export type ToolboxModule = 'planner' | 'ledger';

/** 记账本子视图标签页。 */
export type LedgerTab = 'timeline' | 'assets' | 'stats';

/** 账户类型，与后端 ck_ledger_accounts_type 一致。 */
export type LedgerAccountType = 'CASH' | 'DEBIT' | 'CREDIT' | 'EWALLET' | 'INVEST' | 'DEBT';

/** 分类收支类型。 */
export type LedgerCategoryKind = 'EXPENSE' | 'INCOME';

/** 流水类型。 */
export type LedgerTxType = 'EXPENSE' | 'INCOME' | 'TRANSFER';

/** 报销状态。 */
export type ReimburseStatus = 'NONE' | 'PENDING' | 'DONE';

export interface LedgerBook {
  id: number;
  name: string;
  currency: string;
  isDefault: boolean;
  sortOrder: number;
}

export interface LedgerAccount {
  id: number;
  name: string;
  type: LedgerAccountType;
  balanceCents: number;
  creditLimitCents: number | null;
  billingDay: number | null;
  repaymentDay: number | null;
  includeInNetWorth: boolean;
  icon: string;
  color: string;
  sortOrder: number;
}

export interface LedgerCategory {
  id: number;
  parentId: number | null;
  kind: LedgerCategoryKind;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
}

export interface LedgerBudget {
  id: number;
  bookId: number;
  categoryId: number | null;
  monthKey: string;
  amountCents: number;
}

export interface LedgerTransaction {
  id: number;
  operationId: string | null;
  bookId: number;
  type: LedgerTxType;
  amountCents: number;
  feeCents: number;
  categoryId: number | null;
  accountId: number;
  targetAccountId: number | null;
  occurredDate: string;
  occurredAt: string;
  merchant: string | null;
  note: string | null;
  tags: string[];
  reimburseStatus: ReimburseStatus;
}

export interface LedgerMonthSummary {
  expenseCents: number;
  incomeCents: number;
  netCents: number;
  budgetCents: number;
}

export interface LedgerBootstrapResponse {
  books: LedgerBook[];
  accounts: LedgerAccount[];
  categories: LedgerCategory[];
  budgets: LedgerBudget[];
}

export interface LedgerTransactionsResponse {
  bookId: number;
  month: string;
  transactions: LedgerTransaction[];
  summary: LedgerMonthSummary;
}

export interface SaveTransactionPayload {
  operationId?: string;
  bookId: number;
  type: LedgerTxType;
  amountCents: number;
  feeCents?: number;
  categoryId: number | null;
  accountId: number;
  targetAccountId: number | null;
  occurredDate: string;
  occurredAt?: string;
  merchant?: string | null;
  note?: string | null;
  tags?: string[];
  reimburseStatus?: ReimburseStatus;
}

export interface ParsedQuickEntry {
  type: LedgerTxType;
  amountCents: number | null;
  categoryId: number | null;
  accountId: number | null;
  targetAccountId: number | null;
  occurredDate: string;
  note: string;
  tags: string[];
  reimburseStatus: ReimburseStatus;
  confidence: 'high' | 'medium' | 'low';
}
