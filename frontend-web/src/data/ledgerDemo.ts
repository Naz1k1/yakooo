import type {
  LedgerAccount,
  LedgerBook,
  LedgerBudget,
  LedgerCategory,
  LedgerTransaction,
} from '../types/ledger';
import { addDays, DEFAULT_ZONE_ID, getTodayString } from '../domain/plannerDates';

export interface LocalLedgerState {
  books: LedgerBook[];
  accounts: LedgerAccount[];
  categories: LedgerCategory[];
  budgets: LedgerBudget[];
  transactions: LedgerTransaction[];
  nextId: number;
}

export function createInitialLocalLedgerState(todayStr = getTodayString(DEFAULT_ZONE_ID)): LocalLedgerState {
  const books: LedgerBook[] = [
    { id: 1, name: '日常账本', currency: 'CNY', isDefault: true, sortOrder: 0 },
  ];

  const accounts: LedgerAccount[] = [
    {
      id: 1,
      name: '微信钱包',
      type: 'EWALLET',
      balanceCents: 248650,
      creditLimitCents: null,
      billingDay: null,
      repaymentDay: null,
      includeInNetWorth: true,
      icon: 'message-circle',
      color: '#287a56',
      sortOrder: 1,
    },
    {
      id: 2,
      name: '支付宝',
      type: 'EWALLET',
      balanceCents: 632000,
      creditLimitCents: null,
      billingDay: null,
      repaymentDay: null,
      includeInNetWorth: true,
      icon: 'smartphone',
      color: '#34509e',
      sortOrder: 2,
    },
    {
      id: 3,
      name: '储蓄卡',
      type: 'DEBIT',
      balanceCents: 4520000,
      creditLimitCents: null,
      billingDay: null,
      repaymentDay: null,
      includeInNetWorth: true,
      icon: 'landmark',
      color: '#4e67ab',
      sortOrder: 3,
    },
    {
      id: 4,
      name: '现金',
      type: 'CASH',
      balanceCents: 45000,
      creditLimitCents: null,
      billingDay: null,
      repaymentDay: null,
      includeInNetWorth: true,
      icon: 'banknote',
      color: '#c08424',
      sortOrder: 4,
    },
    {
      id: 5,
      name: '信用卡',
      type: 'CREDIT',
      balanceCents: -138900,
      creditLimitCents: 2000000,
      billingDay: 5,
      repaymentDay: 25,
      includeInNetWorth: true,
      icon: 'credit-card',
      color: '#ae3826',
      sortOrder: 5,
    },
  ];

  const categories: LedgerCategory[] = [
    // 支出
    { id: 1, parentId: null, kind: 'EXPENSE', name: '餐饮', icon: 'utensils', color: '#c08424', sortOrder: 1 },
    { id: 2, parentId: 1, kind: 'EXPENSE', name: '三餐', icon: 'utensils', color: '#c08424', sortOrder: 1 },
    { id: 3, parentId: 1, kind: 'EXPENSE', name: '外卖', icon: 'bike', color: '#c08424', sortOrder: 2 },
    { id: 4, parentId: 1, kind: 'EXPENSE', name: '奶茶咖啡', icon: 'coffee', color: '#c08424', sortOrder: 3 },
    { id: 5, parentId: 1, kind: 'EXPENSE', name: '聚餐零食', icon: 'cookie', color: '#c08424', sortOrder: 4 },

    { id: 6, parentId: null, kind: 'EXPENSE', name: '交通', icon: 'car', color: '#34509e', sortOrder: 2 },
    { id: 7, parentId: 6, kind: 'EXPENSE', name: '地铁公交', icon: 'train', color: '#34509e', sortOrder: 1 },
    { id: 8, parentId: 6, kind: 'EXPENSE', name: '打车', icon: 'car', color: '#34509e', sortOrder: 2 },
    { id: 9, parentId: 6, kind: 'EXPENSE', name: '加油停车', icon: 'fuel', color: '#34509e', sortOrder: 3 },

    { id: 10, parentId: null, kind: 'EXPENSE', name: '购物', icon: 'shopping-bag', color: '#ae3826', sortOrder: 3 },
    { id: 11, parentId: 10, kind: 'EXPENSE', name: '日用百货', icon: 'shopping-basket', color: '#ae3826', sortOrder: 1 },
    { id: 12, parentId: 10, kind: 'EXPENSE', name: '服饰鞋包', icon: 'shirt', color: '#ae3826', sortOrder: 2 },
    { id: 13, parentId: 10, kind: 'EXPENSE', name: '数码家电', icon: 'laptop', color: '#ae3826', sortOrder: 3 },

    { id: 14, parentId: null, kind: 'EXPENSE', name: '居家', icon: 'home', color: '#5d667e', sortOrder: 4 },
    { id: 15, parentId: 14, kind: 'EXPENSE', name: '房租水电', icon: 'zap', color: '#5d667e', sortOrder: 1 },
    { id: 16, parentId: 14, kind: 'EXPENSE', name: '话费网费', icon: 'wifi', color: '#5d667e', sortOrder: 2 },

    { id: 17, parentId: null, kind: 'EXPENSE', name: '娱乐', icon: 'gamepad-2', color: '#6f42c1', sortOrder: 5 },
    { id: 18, parentId: 17, kind: 'EXPENSE', name: '影音会员', icon: 'film', color: '#6f42c1', sortOrder: 1 },
    { id: 19, parentId: 17, kind: 'EXPENSE', name: '运动旅游', icon: 'compass', color: '#6f42c1', sortOrder: 2 },

    { id: 20, parentId: null, kind: 'EXPENSE', name: '医疗', icon: 'heart-pulse', color: '#287a56', sortOrder: 6 },
    { id: 21, parentId: 20, kind: 'EXPENSE', name: '看病买药', icon: 'pill', color: '#287a56', sortOrder: 1 },

    { id: 22, parentId: null, kind: 'EXPENSE', name: '人情', icon: 'gift', color: '#b87816', sortOrder: 7 },
    { id: 23, parentId: null, kind: 'EXPENSE', name: '其他支出', icon: 'more-horizontal', color: '#888072', sortOrder: 8 },

    // 收入
    { id: 24, parentId: null, kind: 'INCOME', name: '工资', icon: 'briefcase', color: '#287a56', sortOrder: 1 },
    { id: 25, parentId: 24, kind: 'INCOME', name: '月薪', icon: 'briefcase', color: '#287a56', sortOrder: 1 },
    { id: 26, parentId: 24, kind: 'INCOME', name: '奖金补贴', icon: 'award', color: '#287a56', sortOrder: 2 },
    { id: 27, parentId: null, kind: 'INCOME', name: '副业', icon: 'sparkles', color: '#34509e', sortOrder: 2 },
    { id: 28, parentId: null, kind: 'INCOME', name: '理财', icon: 'trending-up', color: '#c08424', sortOrder: 3 },
    { id: 29, parentId: null, kind: 'INCOME', name: '其他收入', icon: 'plus-circle', color: '#5d667e', sortOrder: 4 },
  ];

  const budgets: LedgerBudget[] = [
    { id: 1, bookId: 1, categoryId: null, monthKey: 'DEFAULT', amountCents: 500000 },
  ];

  const yesterday = addDays(todayStr, -1);
  const currentMonth = todayStr.slice(0, 7);
  const firstDay = `${currentMonth}-01`;

  const transactions: LedgerTransaction[] = [
    {
      id: 101,
      operationId: null,
      bookId: 1,
      type: 'EXPENSE',
      amountCents: 2800,
      feeCents: 0,
      categoryId: 2,
      accountId: 1,
      targetAccountId: null,
      occurredDate: todayStr,
      occurredAt: `${todayStr}T04:15:00Z`,
      merchant: '黄焖鸡米饭',
      note: '工作日午餐',
      tags: ['工作餐'],
      reimburseStatus: 'NONE',
    },
    {
      id: 102,
      operationId: null,
      bookId: 1,
      type: 'EXPENSE',
      amountCents: 1850,
      feeCents: 0,
      categoryId: 4,
      accountId: 2,
      targetAccountId: null,
      occurredDate: todayStr,
      occurredAt: `${todayStr}T06:40:00Z`,
      merchant: '瑞幸咖啡',
      note: '生椰拿铁',
      tags: [],
      reimburseStatus: 'NONE',
    },
    {
      id: 103,
      operationId: null,
      bookId: 1,
      type: 'EXPENSE',
      amountCents: 3600,
      feeCents: 0,
      categoryId: 8,
      accountId: 5,
      targetAccountId: null,
      occurredDate: yesterday.startsWith(currentMonth) ? yesterday : todayStr,
      occurredAt: `${yesterday.startsWith(currentMonth) ? yesterday : todayStr}T12:20:00Z`,
      merchant: '滴滴出行',
      note: '加班打车回家',
      tags: ['差旅'],
      reimburseStatus: 'PENDING',
    },
    {
      id: 104,
      operationId: null,
      bookId: 1,
      type: 'INCOME',
      amountCents: 1200000,
      feeCents: 0,
      categoryId: 25,
      accountId: 3,
      targetAccountId: null,
      occurredDate: firstDay,
      occurredAt: `${firstDay}T02:00:00Z`,
      merchant: null,
      note: '本月薪资到账',
      tags: [],
      reimburseStatus: 'NONE',
    },
  ];

  return {
    books,
    accounts,
    categories,
    budgets,
    transactions,
    nextId: 200,
  };
}
