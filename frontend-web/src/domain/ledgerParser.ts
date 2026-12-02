import type {
  LedgerAccount,
  LedgerCategory,
  LedgerTxType,
  ParsedQuickEntry,
  ReimburseStatus,
} from '../types/ledger';
import { addDays } from './plannerDates';

/**
 * 一木风格「一句话极速记账」本地规则解析引擎（100% 离线可用，不依赖外部 AI 接口）。
 * 示例输入：
 * - "午饭黄焖鸡28微信"
 * - "昨天打车35.5支付宝"
 * - "发工资15000储蓄卡"
 * - "微信转支付宝500"
 * - "星巴克咖啡 38元 信用卡 #下午茶 待报销"
 */

interface CategoryRule {
  keywords: string[];
  categoryNames: string[];
  kind?: 'EXPENSE' | 'INCOME';
}

const CATEGORY_RULES: CategoryRule[] = [
  // 支出细分（优先匹配具体二级分类）
  {
    keywords: ['奶茶', '咖啡', '星巴克', '瑞幸', '霸王茶姬', '喜茶', '库迪', '蜜雪', '拿铁', '茶饮'],
    categoryNames: ['奶茶咖啡', '餐饮'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['外卖', '美团外卖', '饿了么', '点餐'],
    categoryNames: ['外卖', '餐饮'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['早饭', '早餐', '午饭', '午餐', '晚饭', '晚餐', '夜宵', '食堂', '吃饭', '黄焖鸡', '拉面', '米线', '快餐', '干饭', '买菜', '生鲜'],
    categoryNames: ['三餐', '餐饮'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['聚餐', '火锅', '烧烤', '烤肉', '零食', '水果', '面包', '蛋糕', '超市零食'],
    categoryNames: ['聚餐零食', '餐饮'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['打车', '滴滴', '高德', '花小猪', '网约车', '出租车', '顺风车'],
    categoryNames: ['打车', '交通'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['地铁', '公交', '高铁', '火车', '动车', '飞机', '机票', '车票', '通勤', '一卡通'],
    categoryNames: ['地铁公交', '交通'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['加油', '停车', '洗车', '高速', '过路费', '充电桩', '保养'],
    categoryNames: ['加油停车', '交通'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['房租', '水电', '电费', '水费', '燃气', '煤气', '房贷', '暖气'],
    categoryNames: ['房租水电', '居家'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['话费', '网费', '宽带', '流量', '充话费'],
    categoryNames: ['话费网费', '居家'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['物业', '维修', '开锁', '保洁'],
    categoryNames: ['物业维修', '居家'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['衣服', '裤子', '鞋', '包', '优衣库', '服饰', '帽子', '羽绒服'],
    categoryNames: ['服饰鞋包', '购物'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['手机', '电脑', '耳机', '键盘', '鼠标', '数码', '充电器', '家电', '苹果', '小米'],
    categoryNames: ['数码家电', '购物'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['日用', '超市', '淘宝', '京东', '拼多多', '纸巾', '洗发水', '牙膏', '快递', '百货', '购物'],
    categoryNames: ['日用百货', '购物'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['电影', '会员', 'netflix', 'b站', '爱奇艺', '腾讯视频', 'spotify', '音乐', '云音乐', '演出', '话剧'],
    categoryNames: ['影音会员', '娱乐'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['游戏', 'steam', 'switch', '充值', '皮肤', '点券'],
    categoryNames: ['游戏', '娱乐'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['健身', '游泳', '羽毛球', '旅游', '酒店', '门票', '景点', '跑步'],
    categoryNames: ['运动旅游', '娱乐'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['看病', '买药', '药店', '医院', '挂号', '牙科', '感冒药'],
    categoryNames: ['看病买药', '医疗'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['体检', '保健', '洗牙', '眼镜'],
    categoryNames: ['体检保健', '医疗'],
    kind: 'EXPENSE',
  },
  {
    keywords: ['礼金', '随份子', '送礼', '请客', '发红包', '孝敬'],
    categoryNames: ['人情'],
    kind: 'EXPENSE',
  },
  // 收入细分
  {
    keywords: ['发工资', '工资', '月薪', '薪水', '发薪'],
    categoryNames: ['月薪', '工资'],
    kind: 'INCOME',
  },
  {
    keywords: ['奖金', '年终奖', '绩效', '补贴', '津贴', '加班费'],
    categoryNames: ['奖金补贴', '工资'],
    kind: 'INCOME',
  },
  {
    keywords: ['兼职', '副业', '外快', '稿费', '接单', '闲鱼'],
    categoryNames: ['副业'],
    kind: 'INCOME',
  },
  {
    keywords: ['利息', '理财', '基金', '股票', '分红', '收益', '余额宝'],
    categoryNames: ['理财'],
    kind: 'INCOME',
  },
  {
    keywords: ['报销回款', '报销到账', '收到报销', '退款', '收红包', '红包'],
    categoryNames: ['其他收入'],
    kind: 'INCOME',
  },
];

const ACCOUNT_ALIASES: Array<{ aliases: string[]; targetKeywords: string[] }> = [
  { aliases: ['微信支付', '微信钱包', '微信', 'wx', '零钱'], targetKeywords: ['微信'] },
  { aliases: ['支付宝', 'zfb', '花呗', '余额宝'], targetKeywords: ['支付宝'] },
  { aliases: ['储蓄卡', '银行卡', '工资卡', '借记卡', '招行', '工行', '建行', '中行'], targetKeywords: ['储蓄卡', '银行'] },
  { aliases: ['信用卡', '白条'], targetKeywords: ['信用卡'] },
  { aliases: ['现金', '口袋'], targetKeywords: ['现金'] },
];

function matchAccount(text: string, accounts: LedgerAccount[]): { account: LedgerAccount | null; matchedToken: string | null } {
  const lower = text.toLowerCase();
  // 先直接按用户账户全名匹配（长名称优先）
  const sortedByLen = [...accounts].sort((a, b) => b.name.length - a.name.length);
  for (const acc of sortedByLen) {
    if (lower.includes(acc.name.toLowerCase())) {
      return { account: acc, matchedToken: acc.name };
    }
  }
  // 再按常用别名匹配
  for (const group of ACCOUNT_ALIASES) {
    for (const alias of group.aliases) {
      if (lower.includes(alias)) {
        const found = accounts.find((acc) =>
          group.targetKeywords.some((kw) => acc.name.toLowerCase().includes(kw)),
        );
        if (found) {
          return { account: found, matchedToken: alias };
        }
      }
    }
  }
  return { account: null, matchedToken: null };
}

function extractDate(raw: string, todayStr: string): { date: string; cleaned: string } {
  let working = raw;

  if (working.includes('大前天')) {
    return { date: addDays(todayStr, -3), cleaned: working.replace(/大前天/g, ' ') };
  }
  if (working.includes('前天')) {
    return { date: addDays(todayStr, -2), cleaned: working.replace(/前天/g, ' ') };
  }
  if (working.includes('昨天')) {
    return { date: addDays(todayStr, -1), cleaned: working.replace(/昨天/g, ' ') };
  }
  if (working.includes('今天')) {
    return { date: todayStr, cleaned: working.replace(/今天/g, ' ') };
  }

  // 匹配 YYYY-MM-DD 或 YYYY/MM/DD
  const fullMatch = working.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (fullMatch) {
    const y = Number(fullMatch[1]);
    const m = String(Number(fullMatch[2])).padStart(2, '0');
    const d = String(Number(fullMatch[3])).padStart(2, '0');
    working = working.replace(fullMatch[0], ' ');
    return { date: `${y}-${m}-${d}`, cleaned: working };
  }

  // 匹配 MM月DD日 或 MM-DD（按今年解析）
  const mdMatch = working.match(/(\d{1,2})[月/-](\d{1,2})[日号]?/);
  if (mdMatch) {
    const year = todayStr.slice(0, 4);
    const m = Number(mdMatch[1]);
    const d = Number(mdMatch[2]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      working = working.replace(mdMatch[0], ' ');
      return {
        date: `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        cleaned: working,
      };
    }
  }

  return { date: todayStr, cleaned: working };
}

function extractAmountCents(raw: string): { amountCents: number | null; cleaned: string } {
  // 优先匹配带货币单位或明确数字（支持 28、28.5、28元、28块、¥28.5）
  const unitMatch = raw.match(/[¥￥]?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块|rmb|RMB)/);
  if (unitMatch) {
    const cents = Math.round(Number(unitMatch[1]) * 100);
    if (cents > 0) {
      return { amountCents: cents, cleaned: raw.replace(unitMatch[0], ' ') };
    }
  }

  const prefixMatch = raw.match(/[¥￥]\s*(\d+(?:\.\d{1,2})?)/);
  if (prefixMatch) {
    const cents = Math.round(Number(prefixMatch[1]) * 100);
    if (cents > 0) {
      return { amountCents: cents, cleaned: raw.replace(prefixMatch[0], ' ') };
    }
  }

  const numMatch = raw.match(/(?:^|\s|[^\d.])(\d+(?:\.\d{1,2})?)(?=$|\s|[^\d.])/);
  if (numMatch) {
    const cents = Math.round(Number(numMatch[1]) * 100);
    if (cents > 0) {
      const idx = raw.indexOf(numMatch[1]);
      const cleaned = `${raw.slice(0, idx)} ${raw.slice(idx + numMatch[1].length)}`;
      return { amountCents: cents, cleaned };
    }
  }

  return { amountCents: null, cleaned: raw };
}

function findCategoryByNames(
  categories: LedgerCategory[],
  kind: 'EXPENSE' | 'INCOME',
  names: string[],
): LedgerCategory | null {
  for (const name of names) {
    const exact = categories.find((c) => c.kind === kind && c.name === name);
    if (exact) {
      return exact;
    }
  }
  return null;
}

export function parseQuickEntry(
  rawInput: string,
  accounts: LedgerAccount[],
  categories: LedgerCategory[],
  todayStr: string,
): ParsedQuickEntry {
  const input = rawInput.trim();
  const defaultAccount = accounts[0] ?? null;

  if (!input) {
    const fallbackCat = categories.find((c) => c.kind === 'EXPENSE' && c.parentId !== null)
      ?? categories.find((c) => c.kind === 'EXPENSE')
      ?? null;
    return {
      type: 'EXPENSE',
      amountCents: null,
      categoryId: fallbackCat?.id ?? null,
      accountId: defaultAccount?.id ?? null,
      targetAccountId: null,
      occurredDate: todayStr,
      note: '',
      tags: [],
      reimburseStatus: 'NONE',
      confidence: 'low',
    };
  }

  // 1. 提取 #标签
  const tags: string[] = [];
  let working = input.replace(/#([^\s#]+)/g, (_, tag: string) => {
    const clean = tag.trim();
    if (clean && !tags.includes(clean)) {
      tags.push(clean);
    }
    return ' ';
  });

  // 2. 提取报销标记
  let reimburseStatus: ReimburseStatus = 'NONE';
  if (/待报销|可报销|报销单/.test(working)) {
    reimburseStatus = 'PENDING';
    working = working.replace(/待报销|可报销/g, ' ');
  }

  // 3. 提取日期（先于金额提取，防止 "12月2日" 干扰数字）
  const dateRes = extractDate(working, todayStr);
  working = dateRes.cleaned;

  // 4. 提取金额
  const amountRes = extractAmountCents(working);
  working = amountRes.cleaned;

  // 5. 检测转账语句（如 "微信转支付宝500"、"转账 储蓄卡 到 微信 2000"）
  const transferMatch = working.match(/([^\s转到至]+)\s*(?:转入|转到|转至|转)\s*([^\s转到至]+)/);
  if (transferMatch || /转账/.test(working)) {
    const fromText = transferMatch ? transferMatch[1] : working;
    const toText = transferMatch ? transferMatch[2] : working;
    const fromAcc = matchAccount(fromText, accounts).account ?? defaultAccount;
    let toAcc = matchAccount(toText, accounts).account;
    if (!toAcc || (fromAcc && toAcc.id === fromAcc.id)) {
      toAcc = accounts.find((a) => !fromAcc || a.id !== fromAcc.id) ?? null;
    }
    const cleanNote = working
      .replace(/转账/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      type: 'TRANSFER',
      amountCents: amountRes.amountCents,
      categoryId: null,
      accountId: fromAcc?.id ?? null,
      targetAccountId: toAcc?.id ?? null,
      occurredDate: dateRes.date,
      note: cleanNote,
      tags,
      reimburseStatus: 'NONE',
      confidence: amountRes.amountCents && fromAcc && toAcc ? 'high' : 'medium',
    };
  }

  // 6. 匹配账户并从文本中剥离账户词
  const accMatch = matchAccount(working, accounts);
  if (accMatch.matchedToken) {
    working = working.replace(new RegExp(accMatch.matchedToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ');
  }

  // 7. 判断收支方向与分类
  let detectedType: LedgerTxType = 'EXPENSE';
  let matchedCategory: LedgerCategory | null = null;

  const lowerWork = working.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((kw) => lowerWork.includes(kw.toLowerCase()))) {
      const kind = rule.kind ?? 'EXPENSE';
      detectedType = kind;
      matchedCategory = findCategoryByNames(categories, kind, rule.categoryNames);
      if (matchedCategory) {
        break;
      }
    }
  }

  // 如果规则词未命中，尝试直接匹配用户自定义的分类名称
  if (!matchedCategory) {
    const sortedCats = [...categories].sort((a, b) => b.name.length - a.name.length);
    for (const cat of sortedCats) {
      if (lowerWork.includes(cat.name.toLowerCase())) {
        matchedCategory = cat;
        detectedType = cat.kind;
        break;
      }
    }
  }

  // 显式收入提示词兜底
  if (!matchedCategory && /收入|到账|赚了|入账|收款/.test(working)) {
    detectedType = 'INCOME';
  }

  if (!matchedCategory) {
    if (detectedType === 'INCOME') {
      matchedCategory =
        categories.find((c) => c.kind === 'INCOME' && c.name === '其他收入')
        ?? categories.find((c) => c.kind === 'INCOME')
        ?? null;
    } else {
      matchedCategory =
        categories.find((c) => c.kind === 'EXPENSE' && c.name === '其他支出')
        ?? categories.find((c) => c.kind === 'EXPENSE' && c.parentId !== null)
        ?? categories.find((c) => c.kind === 'EXPENSE')
        ?? null;
    }
  }

  const cleanNote = working.replace(/\s+/g, ' ').trim();
  const confidence: ParsedQuickEntry['confidence'] =
    amountRes.amountCents !== null && matchedCategory !== null
      ? 'high'
      : amountRes.amountCents !== null
        ? 'medium'
        : 'low';

  return {
    type: detectedType,
    amountCents: amountRes.amountCents,
    categoryId: matchedCategory?.id ?? null,
    accountId: (accMatch.account ?? defaultAccount)?.id ?? null,
    targetAccountId: null,
    occurredDate: dateRes.date,
    note: cleanNote,
    tags,
    reimburseStatus,
    confidence,
  };
}
