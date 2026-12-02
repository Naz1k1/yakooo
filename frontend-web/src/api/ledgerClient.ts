import type {
  LedgerAccount,
  LedgerAccountType,
  LedgerBook,
  LedgerBootstrapResponse,
  LedgerBudget,
  LedgerCategory,
  LedgerCategoryKind,
  LedgerTransaction,
  LedgerTransactionsResponse,
  SaveTransactionPayload,
} from '../types/ledger';
import { ApiError, createOperationId } from './syncClient';

function resolveUrl(baseUrl: string, path: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  return cleanBase ? `${cleanBase}${path}` : path;
}

async function requestJson<T>(baseUrl: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(resolveUrl(baseUrl, path), {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    let message = `请求失败（HTTP ${response.status}）`;
    try {
      const text = await response.text();
      if (text) {
        const json = JSON.parse(text) as { message?: string; detail?: string; error?: string };
        message = json.message || json.detail || json.error || message;
      }
    } catch {
      // 忽略解析异常
    }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export async function fetchLedgerBootstrap(baseUrl = ''): Promise<LedgerBootstrapResponse> {
  return requestJson<LedgerBootstrapResponse>(baseUrl, '/api/v1/ledger/bootstrap');
}

export async function fetchLedgerTransactions(
  bookId: number,
  month: string,
  baseUrl = '',
): Promise<LedgerTransactionsResponse> {
  const params = new URLSearchParams({ bookId: String(bookId), month });
  return requestJson<LedgerTransactionsResponse>(baseUrl, `/api/v1/ledger/transactions?${params.toString()}`);
}

export async function createLedgerTransaction(
  payload: SaveTransactionPayload,
  baseUrl = '',
): Promise<LedgerTransaction> {
  return requestJson<LedgerTransaction>(baseUrl, '/api/v1/ledger/transactions', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      operationId: payload.operationId ?? createOperationId(),
    }),
  });
}

export async function updateLedgerTransaction(
  id: number,
  payload: SaveTransactionPayload,
  baseUrl = '',
): Promise<LedgerTransaction> {
  return requestJson<LedgerTransaction>(baseUrl, `/api/v1/ledger/transactions/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteLedgerTransaction(id: number, baseUrl = ''): Promise<void> {
  return requestJson<void>(baseUrl, `/api/v1/ledger/transactions/${id}`, {
    method: 'DELETE',
  });
}

export async function createLedgerBook(
  name: string,
  currency = 'CNY',
  baseUrl = '',
): Promise<LedgerBook> {
  return requestJson<LedgerBook>(baseUrl, '/api/v1/ledger/books', {
    method: 'POST',
    body: JSON.stringify({ name, currency }),
  });
}

export async function createLedgerAccount(
  payload: {
    name: string;
    type: LedgerAccountType;
    balanceCents: number;
    creditLimitCents?: number | null;
    billingDay?: number | null;
    repaymentDay?: number | null;
    includeInNetWorth?: boolean;
    icon?: string;
    color?: string;
  },
  baseUrl = '',
): Promise<LedgerAccount> {
  return requestJson<LedgerAccount>(baseUrl, '/api/v1/ledger/accounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateLedgerAccount(
  id: number,
  payload: {
    name?: string;
    type?: LedgerAccountType;
    balanceCents?: number;
    creditLimitCents?: number | null;
    billingDay?: number | null;
    repaymentDay?: number | null;
    includeInNetWorth?: boolean;
  },
  baseUrl = '',
): Promise<LedgerAccount> {
  return requestJson<LedgerAccount>(baseUrl, `/api/v1/ledger/accounts/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteLedgerAccount(id: number, baseUrl = ''): Promise<void> {
  return requestJson<void>(baseUrl, `/api/v1/ledger/accounts/${id}`, {
    method: 'DELETE',
  });
}

export async function createLedgerCategory(
  payload: {
    parentId?: number | null;
    kind: LedgerCategoryKind;
    name: string;
    icon?: string;
    color?: string;
  },
  baseUrl = '',
): Promise<LedgerCategory> {
  return requestJson<LedgerCategory>(baseUrl, '/api/v1/ledger/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function upsertLedgerBudget(
  payload: {
    bookId: number;
    monthKey: string;
    categoryId?: number | null;
    amountCents: number;
  },
  baseUrl = '',
): Promise<LedgerBudget> {
  return requestJson<LedgerBudget>(baseUrl, '/api/v1/ledger/budgets', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
