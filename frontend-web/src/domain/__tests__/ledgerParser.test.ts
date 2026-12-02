import { describe, expect, it } from 'vitest';
import { createInitialLocalLedgerState } from '../../data/ledgerDemo';
import { evaluateMoneyExpression, exportTransactionsCsv, formatCents } from '../ledgerFormat';
import { parseQuickEntry } from '../ledgerParser';

describe('ledgerParser & ledgerFormat', () => {
  const demo = createInitialLocalLedgerState('2026-12-02');

  it('解析常见一句话支出（金额、分类、账户、备注、标签）', () => {
    const parsed = parseQuickEntry('昨天 星巴克咖啡 38.5元 微信 #下午茶 待报销', demo.accounts, demo.categories, '2026-12-02');
    expect(parsed.type).toBe('EXPENSE');
    expect(parsed.amountCents).toBe(3850);
    expect(parsed.occurredDate).toBe('2026-12-01');
    expect(parsed.accountId).toBe(1); // 微信钱包
    expect(parsed.categoryId).toBe(4); // 奶茶咖啡
    expect(parsed.tags).toEqual(['下午茶']);
    expect(parsed.reimburseStatus).toBe('PENDING');
    expect(parsed.note).toContain('星巴克咖啡');
  });

  it('解析收入与转账语句', () => {
    const income = parseQuickEntry('发工资15000储蓄卡', demo.accounts, demo.categories, '2026-12-02');
    expect(income.type).toBe('INCOME');
    expect(income.amountCents).toBe(1500000);
    expect(income.accountId).toBe(3); // 储蓄卡
    expect(income.categoryId).toBe(25); // 月薪

    const transfer = parseQuickEntry('微信转支付宝500', demo.accounts, demo.categories, '2026-12-02');
    expect(transfer.type).toBe('TRANSFER');
    expect(transfer.amountCents).toBe(50000);
    expect(transfer.accountId).toBe(1); // 微信钱包
    expect(transfer.targetAccountId).toBe(2); // 支付宝
  });

  it('日期中的数字不会被误识别为金额', () => {
    const parsed = parseQuickEntry('12月01日 打车 26 支付宝', demo.accounts, demo.categories, '2026-12-02');
    expect(parsed.occurredDate).toBe('2026-12-01');
    expect(parsed.amountCents).toBe(2600);
    expect(parsed.accountId).toBe(2);
    expect(parsed.categoryId).toBe(8); // 打车
  });

  it('支持计算器加减表达式与金额格式化', () => {
    expect(evaluateMoneyExpression('18+12.5-0.5')).toBe(3000);
    expect(formatCents(12345)).toBe('123.45');
    expect(formatCents(-500)).toBe('-5.00');
  });

  it('支持导出带 BOM 的 CSV 账单', () => {
    const catMap = new Map(demo.categories.map((c) => [c.id, c]));
    const accMap = new Map(demo.accounts.map((a) => [a.id, a]));
    const csv = exportTransactionsCsv(demo.transactions, catMap, accMap);
    expect(csv.startsWith('\uFEFF日期,类型,分类')).toBe(true);
    expect(csv).toContain('黄焖鸡米饭');
  });
});
