import type { LedgerAccount, LedgerCategory, LedgerTransaction } from '../types/ledger';
import { addDays, getWeekdayLabel } from './plannerDates';

/** 将“分”格式化为带两位小数的金额字符串，如 12345 -> "123.45"。 */
export function formatCents(cents: number, withSign = false): string {
  const negative = cents < 0;
  const absYuan = (Math.abs(cents) / 100).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (negative) {
    return `-${absYuan}`;
  }
  return withSign && cents > 0 ? `+${absYuan}` : absYuan;
}

/** 将“元”文本安全解析为整数“分”，无效时返回 null。 */
export function parseYuanToCents(input: string): number | null {
  const cleaned = input.trim().replace(/[¥￥,，]/g, '');
  if (!cleaned || !/^[+-]?\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 100);
}

/** 安全计算记账计算器表达式（仅支持加减法与小数，如 "18+12.5-3"）。 */
export function evaluateMoneyExpression(expr: string): number | null {
  const normalized = expr.replace(/\s+/g, '').replace(/[＋]/g, '+').replace(/[－]/g, '-');
  if (!normalized || !/^[\d.+-]+$/.test(normalized)) {
    return null;
  }
  const tokens = normalized.match(/[+-]?[\d.]+/g);
  if (!tokens || tokens.join('') !== normalized) {
    return null;
  }
  let totalCents = 0;
  for (const token of tokens) {
    const cents = parseYuanToCents(token);
    if (cents === null) {
      return null;
    }
    totalCents += cents;
  }
  return totalCents;
}

/** 增减 yyyy-MM 月份字符串。 */
export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return dt.toISOString().slice(0, 7);
}

/** 将 yyyy-MM 格式化为中文月份标题，如 "2026年12月"。 */
export function formatMonthTitle(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${y}年${m}月`;
}

/** 获取指定 yyyy-MM 月份的总天数。 */
export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** 将交易日期格式化为“12月02日 · 今天”形式。 */
export function formatLedgerDateGroup(dayStr: string, todayStr: string): string {
  const [, m, d] = dayStr.split('-').map(Number);
  const base = `${m}月${String(d).padStart(2, '0')}日`;
  if (dayStr === todayStr) {
    return `${base} · 今天`;
  }
  if (dayStr === addDays(todayStr, -1)) {
    return `${base} · 昨天`;
  }
  if (dayStr === addDays(todayStr, -2)) {
    return `${base} · 前天`;
  }
  return `${base} · ${getWeekdayLabel(dayStr)}`;
}

/** 导出当前筛选流水为 UTF-8 BOM CSV 文件，兼容 Excel 直接打开。 */
export function exportTransactionsCsv(
  transactions: LedgerTransaction[],
  categoriesById: Map<number, LedgerCategory>,
  accountsById: Map<number, LedgerAccount>,
): string {
  const header = ['日期', '类型', '分类', '账户', '转入账户', '金额(元)', '手续费(元)', '备注', '标签', '报销状态'];
  const typeLabel: Record<LedgerTransaction['type'], string> = {
    EXPENSE: '支出',
    INCOME: '收入',
    TRANSFER: '转账',
  };
  const reimburseLabel: Record<LedgerTransaction['reimburseStatus'], string> = {
    NONE: '无需报销',
    PENDING: '待报销',
    DONE: '已报销',
  };

  const escapeCsv = (val: string) => {
    if (/[",\n]/.test(val)) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const lines = [header.join(',')];
  for (const tx of transactions) {
    const cat = tx.categoryId ? categoriesById.get(tx.categoryId) : null;
    const parent = cat?.parentId ? categoriesById.get(cat.parentId) : null;
    const catName = cat ? (parent ? `${parent.name}/${cat.name}` : cat.name) : tx.type === 'TRANSFER' ? '账户互转' : '未分类';
    const accountName = accountsById.get(tx.accountId)?.name ?? '';
    const targetName = tx.targetAccountId ? (accountsById.get(tx.targetAccountId)?.name ?? '') : '';

    lines.push(
      [
        tx.occurredDate,
        typeLabel[tx.type],
        catName,
        accountName,
        targetName,
        (tx.amountCents / 100).toFixed(2),
        (tx.feeCents / 100).toFixed(2),
        [tx.merchant, tx.note].filter(Boolean).join(' · '),
        tx.tags.join(' '),
        reimburseLabel[tx.reimburseStatus],
      ]
        .map(escapeCsv)
        .join(','),
    );
  }

  return `\uFEFF${lines.join('\n')}\n`;
}

export const ACCOUNT_TYPE_LABELS: Record<LedgerAccount['type'], string> = {
  EWALLET: '电子钱包',
  DEBIT: '储蓄卡',
  CASH: '现金',
  CREDIT: '信用卡',
  INVEST: '投资账户',
  DEBT: '借入借出',
};
