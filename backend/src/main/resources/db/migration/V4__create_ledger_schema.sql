-- Yakooo 记账模块 MVP 数据库结构（V4）
-- 金额统一以 BIGINT 分（cents）存储，避免浮点精度误差。

CREATE TABLE ledger_books (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    currency VARCHAR(12) NOT NULL DEFAULT 'CNY',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    deleted_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    KEY ix_ledger_books_active (deleted_at, sort_order, id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE ledger_accounts (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(16) NOT NULL,
    balance_cents BIGINT NOT NULL DEFAULT 0,
    credit_limit_cents BIGINT NULL,
    billing_day TINYINT NULL,
    repayment_day TINYINT NULL,
    include_in_net_worth BOOLEAN NOT NULL DEFAULT TRUE,
    icon VARCHAR(32) NOT NULL DEFAULT 'wallet',
    color VARCHAR(32) NOT NULL DEFAULT '#34509e',
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    deleted_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    KEY ix_ledger_accounts_active (deleted_at, sort_order, id),
    CONSTRAINT ck_ledger_accounts_type CHECK (type IN ('CASH', 'DEBIT', 'CREDIT', 'EWALLET', 'INVEST', 'DEBT')),
    CONSTRAINT ck_ledger_accounts_billing_day CHECK (billing_day IS NULL OR (billing_day BETWEEN 1 AND 31)),
    CONSTRAINT ck_ledger_accounts_repayment_day CHECK (repayment_day IS NULL OR (repayment_day BETWEEN 1 AND 31))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE ledger_categories (
    id BIGINT NOT NULL AUTO_INCREMENT,
    parent_id BIGINT NULL,
    kind VARCHAR(10) NOT NULL,
    name VARCHAR(64) NOT NULL,
    icon VARCHAR(32) NOT NULL DEFAULT 'tag',
    color VARCHAR(32) NOT NULL DEFAULT '#34509e',
    sort_order INT NOT NULL DEFAULT 0,
    deleted_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    KEY ix_ledger_categories_kind (kind, deleted_at, parent_id, sort_order, id),
    CONSTRAINT fk_ledger_categories_parent FOREIGN KEY (parent_id) REFERENCES ledger_categories (id) ON DELETE SET NULL,
    CONSTRAINT ck_ledger_categories_kind CHECK (kind IN ('EXPENSE', 'INCOME'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE ledger_transactions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    operation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    book_id BIGINT NOT NULL,
    type VARCHAR(12) NOT NULL,
    amount_cents BIGINT NOT NULL,
    fee_cents BIGINT NOT NULL DEFAULT 0,
    category_id BIGINT NULL,
    account_id BIGINT NOT NULL,
    target_account_id BIGINT NULL,
    occurred_date DATE NOT NULL,
    occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    merchant VARCHAR(150) NULL,
    note VARCHAR(500) NULL,
    tags_json VARCHAR(500) NULL,
    reimburse_status VARCHAR(12) NOT NULL DEFAULT 'NONE',
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    deleted_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_ledger_tx_operation (operation_id),
    KEY ix_ledger_tx_book_date (book_id, deleted_at, occurred_date, occurred_at, id),
    KEY ix_ledger_tx_account (account_id, deleted_at, occurred_date),
    KEY ix_ledger_tx_category (category_id, deleted_at, occurred_date),
    CONSTRAINT fk_ledger_tx_book FOREIGN KEY (book_id) REFERENCES ledger_books (id),
    CONSTRAINT fk_ledger_tx_category FOREIGN KEY (category_id) REFERENCES ledger_categories (id),
    CONSTRAINT fk_ledger_tx_account FOREIGN KEY (account_id) REFERENCES ledger_accounts (id),
    CONSTRAINT fk_ledger_tx_target_account FOREIGN KEY (target_account_id) REFERENCES ledger_accounts (id),
    CONSTRAINT ck_ledger_tx_type CHECK (type IN ('EXPENSE', 'INCOME', 'TRANSFER')),
    CONSTRAINT ck_ledger_tx_amount CHECK (amount_cents > 0),
    CONSTRAINT ck_ledger_tx_fee CHECK (fee_cents >= 0),
    CONSTRAINT ck_ledger_tx_reimburse CHECK (reimburse_status IN ('NONE', 'PENDING', 'DONE'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE ledger_budgets (
    id BIGINT NOT NULL AUTO_INCREMENT,
    book_id BIGINT NOT NULL,
    category_id BIGINT NULL,
    month_key VARCHAR(7) NOT NULL DEFAULT 'DEFAULT',
    amount_cents BIGINT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_ledger_budget_scope (book_id, month_key, category_id),
    CONSTRAINT fk_ledger_budget_book FOREIGN KEY (book_id) REFERENCES ledger_books (id) ON DELETE CASCADE,
    CONSTRAINT fk_ledger_budget_category FOREIGN KEY (category_id) REFERENCES ledger_categories (id) ON DELETE CASCADE,
    CONSTRAINT ck_ledger_budget_amount CHECK (amount_cents >= 0)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- 初始化默认账本
INSERT INTO ledger_books (name, currency, is_default, sort_order)
VALUES ('日常账本', 'CNY', TRUE, 0);
SET @default_book_id = LAST_INSERT_ID();

-- 初始化默认月预算（¥5,000.00）
INSERT INTO ledger_budgets (book_id, category_id, month_key, amount_cents)
VALUES (@default_book_id, NULL, 'DEFAULT', 500000);

-- 初始化默认资产账户
INSERT INTO ledger_accounts (name, type, balance_cents, credit_limit_cents, billing_day, repayment_day, include_in_net_worth, icon, color, sort_order)
VALUES
    ('微信钱包', 'EWALLET', 0, NULL, NULL, NULL, TRUE, 'message-circle', '#287a56', 1),
    ('支付宝', 'EWALLET', 0, NULL, NULL, NULL, TRUE, 'smartphone', '#34509e', 2),
    ('储蓄卡', 'DEBIT', 0, NULL, NULL, NULL, TRUE, 'landmark', '#4e67ab', 3),
    ('现金', 'CASH', 0, NULL, NULL, NULL, TRUE, 'banknote', '#c08424', 4),
    ('信用卡', 'CREDIT', 0, 2000000, 5, 25, TRUE, 'credit-card', '#ae3826', 5);

-- 初始化支出二级分类
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'EXPENSE', '餐饮', 'utensils', '#c08424', 1);
SET @cat_food = LAST_INSERT_ID();
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES
    (@cat_food, 'EXPENSE', '三餐', 'utensils', '#c08424', 1),
    (@cat_food, 'EXPENSE', '外卖', 'bike', '#c08424', 2),
    (@cat_food, 'EXPENSE', '奶茶咖啡', 'coffee', '#c08424', 3),
    (@cat_food, 'EXPENSE', '聚餐零食', 'cookie', '#c08424', 4);

INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'EXPENSE', '交通', 'car', '#34509e', 2);
SET @cat_traffic = LAST_INSERT_ID();
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES
    (@cat_traffic, 'EXPENSE', '地铁公交', 'train', '#34509e', 1),
    (@cat_traffic, 'EXPENSE', '打车', 'car', '#34509e', 2),
    (@cat_traffic, 'EXPENSE', '加油停车', 'fuel', '#34509e', 3);

INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'EXPENSE', '购物', 'shopping-bag', '#ae3826', 3);
SET @cat_shopping = LAST_INSERT_ID();
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES
    (@cat_shopping, 'EXPENSE', '日用百货', 'shopping-basket', '#ae3826', 1),
    (@cat_shopping, 'EXPENSE', '服饰鞋包', 'shirt', '#ae3826', 2),
    (@cat_shopping, 'EXPENSE', '数码家电', 'laptop', '#ae3826', 3);

INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'EXPENSE', '居家', 'home', '#5d667e', 4);
SET @cat_home = LAST_INSERT_ID();
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES
    (@cat_home, 'EXPENSE', '房租水电', 'zap', '#5d667e', 1),
    (@cat_home, 'EXPENSE', '话费网费', 'wifi', '#5d667e', 2),
    (@cat_home, 'EXPENSE', '物业维修', 'wrench', '#5d667e', 3);

INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'EXPENSE', '娱乐', 'gamepad-2', '#6f42c1', 5);
SET @cat_fun = LAST_INSERT_ID();
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES
    (@cat_fun, 'EXPENSE', '影音会员', 'film', '#6f42c1', 1),
    (@cat_fun, 'EXPENSE', '游戏', 'gamepad-2', '#6f42c1', 2),
    (@cat_fun, 'EXPENSE', '运动旅游', 'compass', '#6f42c1', 3);

INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'EXPENSE', '医疗', 'heart-pulse', '#287a56', 6);
SET @cat_med = LAST_INSERT_ID();
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES
    (@cat_med, 'EXPENSE', '看病买药', 'pill', '#287a56', 1),
    (@cat_med, 'EXPENSE', '体检保健', 'heart-pulse', '#287a56', 2);

INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'EXPENSE', '人情', 'gift', '#b87816', 7);
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'EXPENSE', '其他支出', 'more-horizontal', '#888072', 8);

-- 初始化收入二级分类
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'INCOME', '工资', 'briefcase', '#287a56', 1);
SET @cat_salary = LAST_INSERT_ID();
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES
    (@cat_salary, 'INCOME', '月薪', 'briefcase', '#287a56', 1),
    (@cat_salary, 'INCOME', '奖金补贴', 'award', '#287a56', 2);

INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'INCOME', '副业', 'sparkles', '#34509e', 2);
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'INCOME', '理财', 'trending-up', '#c08424', 3);
INSERT INTO ledger_categories (parent_id, kind, name, icon, color, sort_order) VALUES (NULL, 'INCOME', '其他收入', 'plus-circle', '#5d667e', 4);
