package com.yakooo.backend.ledger;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import com.yakooo.backend.ledger.mapper.LedgerAccountMapper;
import com.yakooo.backend.ledger.mapper.LedgerBookMapper;
import com.yakooo.backend.ledger.mapper.LedgerBudgetMapper;
import com.yakooo.backend.ledger.mapper.LedgerCategoryMapper;
import com.yakooo.backend.ledger.mapper.LedgerTransactionMapper;
import com.yakooo.backend.ledger.model.LedgerAccount;
import com.yakooo.backend.ledger.model.LedgerAccount.AccountType;
import com.yakooo.backend.ledger.model.LedgerBook;
import com.yakooo.backend.ledger.model.LedgerBudget;
import com.yakooo.backend.ledger.model.LedgerCategory;
import com.yakooo.backend.ledger.model.LedgerCategory.Kind;
import com.yakooo.backend.ledger.model.LedgerTransaction;
import com.yakooo.backend.ledger.model.LedgerTransaction.ReimburseStatus;
import com.yakooo.backend.ledger.model.LedgerTransaction.TxType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * 记账模块核心业务服务（支持幂等 operationId 以便未来移动端离线同步）。
 */
@Service
public class LedgerApiService {

    private final LedgerBookMapper books;
    private final LedgerAccountMapper accounts;
    private final LedgerCategoryMapper categories;
    private final LedgerTransactionMapper transactions;
    private final LedgerBudgetMapper budgets;
    private final ZoneId zoneId;

    public LedgerApiService(
            LedgerBookMapper books,
            LedgerAccountMapper accounts,
            LedgerCategoryMapper categories,
            LedgerTransactionMapper transactions,
            LedgerBudgetMapper budgets,
            @Value("${app.tasks.zone-id:Asia/Shanghai}") String zoneId) {
        this.books = books;
        this.accounts = accounts;
        this.categories = categories;
        this.transactions = transactions;
        this.budgets = budgets;
        this.zoneId = ZoneId.of(zoneId);
    }

    @Transactional(readOnly = true)
    public BootstrapResponse bootstrap() {
        List<BookResponse> bookList = books.findActiveBooks().stream().map(BookResponse::from).toList();
        List<AccountResponse> accountList = accounts.findActiveAccounts().stream().map(AccountResponse::from).toList();
        List<CategoryResponse> categoryList = categories.findActiveCategories().stream().map(CategoryResponse::from).toList();
        List<BudgetResponse> budgetList = budgets.findAllBudgets().stream().map(BudgetResponse::from).toList();
        return new BootstrapResponse(bookList, accountList, categoryList, budgetList);
    }

    @Transactional(readOnly = true)
    public TransactionsPageResponse listTransactions(Long bookId, String monthKey) {
        LedgerBook book = resolveBook(bookId);
        YearMonth month = parseYearMonthOrDefault(monthKey);
        LocalDate start = month.atDay(1);
        LocalDate end = start.plusMonths(1);

        List<LedgerTransaction> rows = transactions.findInBookMonth(book.getId(), start, end);
        long expenseCents = 0L;
        long incomeCents = 0L;
        for (LedgerTransaction tx : rows) {
            if (tx.getType() == TxType.EXPENSE) {
                expenseCents += tx.getAmountCents();
            } else if (tx.getType() == TxType.INCOME) {
                incomeCents += tx.getAmountCents();
            }
        }

        long budgetCents = resolveMonthlyBudgetCents(book.getId(), month.toString());
        MonthSummary summary = new MonthSummary(expenseCents, incomeCents, incomeCents - expenseCents, budgetCents);
        List<TransactionResponse> items = rows.stream().map(TransactionResponse::from).toList();
        return new TransactionsPageResponse(book.getId(), month.toString(), items, summary);
    }

    @Transactional
    public TransactionResponse createTransaction(CreateTransactionRequest req) {
        if (req == null) {
            throw badRequest("Request body is required");
        }
        String opId = normalizeOperationId(req.operationId());
        if (opId != null) {
            LedgerTransaction existing = transactions.findByOperationId(opId);
            if (existing != null) {
                if (existing.getDeletedAt() != null) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Transaction operationId was already deleted");
                }
                return TransactionResponse.from(existing);
            }
        }

        ValidatedTx validated = validateTransactionInput(
                req.bookId(), req.type(), req.amountCents(), req.feeCents(),
                req.categoryId(), req.accountId(), req.targetAccountId(),
                req.occurredDate(), req.occurredAt(), req.merchant(), req.note(),
                req.tags(), req.reimburseStatus());

        LedgerTransaction tx = new LedgerTransaction();
        tx.setOperationId(opId);
        tx.setBookId(validated.bookId());
        tx.setType(validated.type());
        tx.setAmountCents(validated.amountCents());
        tx.setFeeCents(validated.feeCents());
        tx.setCategoryId(validated.categoryId());
        tx.setAccountId(validated.accountId());
        tx.setTargetAccountId(validated.targetAccountId());
        tx.setOccurredDate(validated.occurredDate());
        tx.setOccurredAt(validated.occurredAt());
        tx.setMerchant(validated.merchant());
        tx.setNote(validated.note());
        tx.setTagsJson(encodeTags(validated.tags()));
        tx.setReimburseStatus(validated.reimburseStatus());

        transactions.insert(tx);
        applyBalanceEffect(tx, 1);

        return TransactionResponse.from(transactions.selectById(tx.getId()));
    }

    @Transactional
    public TransactionResponse updateTransaction(long id, UpdateTransactionRequest req) {
        if (req == null) {
            throw badRequest("Request body is required");
        }
        LedgerTransaction existing = transactions.findActiveByIdForUpdate(id);
        if (existing == null) {
            throw notFound("Transaction not found: " + id);
        }

        // 先回滚旧流水的账户余额影响，再应用新参数
        applyBalanceEffect(existing, -1);

        ValidatedTx validated = validateTransactionInput(
                req.bookId() != null ? req.bookId() : existing.getBookId(),
                req.type() != null ? req.type() : existing.getType().name(),
                req.amountCents() != null ? req.amountCents() : existing.getAmountCents(),
                req.feeCents() != null ? req.feeCents() : existing.getFeeCents(),
                req.categoryId(),
                req.accountId() != null ? req.accountId() : existing.getAccountId(),
                req.targetAccountId(),
                req.occurredDate() != null ? req.occurredDate() : existing.getOccurredDate().toString(),
                req.occurredAt() != null ? req.occurredAt() : existing.getOccurredAt().toString(),
                req.merchant(),
                req.note(),
                req.tags() != null ? req.tags() : decodeTags(existing.getTagsJson()),
                req.reimburseStatus() != null ? req.reimburseStatus() : existing.getReimburseStatus().name());

        existing.setBookId(validated.bookId());
        existing.setType(validated.type());
        existing.setAmountCents(validated.amountCents());
        existing.setFeeCents(validated.feeCents());
        existing.setCategoryId(validated.categoryId());
        existing.setAccountId(validated.accountId());
        existing.setTargetAccountId(validated.targetAccountId());
        existing.setOccurredDate(validated.occurredDate());
        existing.setOccurredAt(validated.occurredAt());
        existing.setMerchant(validated.merchant());
        existing.setNote(validated.note());
        existing.setTagsJson(encodeTags(validated.tags()));
        existing.setReimburseStatus(validated.reimburseStatus());

        transactions.updateById(existing);
        applyBalanceEffect(existing, 1);

        return TransactionResponse.from(transactions.selectById(existing.getId()));
    }

    @Transactional
    public void deleteTransaction(long id) {
        LedgerTransaction existing = transactions.findActiveByIdForUpdate(id);
        if (existing == null) {
            throw notFound("Transaction not found: " + id);
        }
        int updated = transactions.softDelete(id);
        if (updated == 0) {
            throw notFound("Transaction not found: " + id);
        }
        applyBalanceEffect(existing, -1);
    }

    @Transactional
    public BookResponse createBook(CreateBookRequest req) {
        if (req == null || req.name() == null || req.name().isBlank()) {
            throw badRequest("Book name is required");
        }
        String name = req.name().trim();
        if (name.length() > 100) {
            throw badRequest("Book name must be <= 100 characters");
        }
        LedgerBook book = new LedgerBook();
        book.setName(name);
        book.setCurrency(req.currency() == null || req.currency().isBlank() ? "CNY" : req.currency().trim().toUpperCase());
        book.setIsDefault(false);
        book.setSortOrder((int) books.findActiveBooks().size());
        books.insert(book);
        return BookResponse.from(books.selectById(book.getId()));
    }

    @Transactional
    public AccountResponse createAccount(AccountRequest req) {
        if (req == null || req.name() == null || req.name().isBlank()) {
            throw badRequest("Account name is required");
        }
        AccountType type = parseAccountType(req.type());
        LedgerAccount account = new LedgerAccount();
        account.setName(req.name().trim());
        account.setType(type);
        account.setBalanceCents(req.balanceCents() == null ? 0L : req.balanceCents());
        account.setCreditLimitCents(req.creditLimitCents());
        account.setBillingDay(validateDayOfMonth(req.billingDay(), "billingDay"));
        account.setRepaymentDay(validateDayOfMonth(req.repaymentDay(), "repaymentDay"));
        account.setIncludeInNetWorth(req.includeInNetWorth() == null ? Boolean.TRUE : req.includeInNetWorth());
        account.setIcon(nonBlankOrDefault(req.icon(), "wallet", 32));
        account.setColor(nonBlankOrDefault(req.color(), "#34509e", 32));
        account.setSortOrder(accounts.findActiveAccounts().size() + 1);
        accounts.insert(account);
        return AccountResponse.from(accounts.selectById(account.getId()));
    }

    @Transactional
    public AccountResponse updateAccount(long id, AccountRequest req) {
        if (req == null) {
            throw badRequest("Request body is required");
        }
        LedgerAccount account = accounts.findActiveByIdForUpdate(id);
        if (account == null) {
            throw notFound("Account not found: " + id);
        }
        if (req.name() != null) {
            if (req.name().isBlank() || req.name().trim().length() > 100) {
                throw badRequest("Account name must be 1..100 characters");
            }
            account.setName(req.name().trim());
        }
        if (req.type() != null) {
            account.setType(parseAccountType(req.type()));
        }
        if (req.balanceCents() != null) {
            account.setBalanceCents(req.balanceCents());
        }
        if (req.creditLimitCents() != null) {
            account.setCreditLimitCents(req.creditLimitCents());
        }
        if (req.billingDay() != null) {
            account.setBillingDay(validateDayOfMonth(req.billingDay(), "billingDay"));
        }
        if (req.repaymentDay() != null) {
            account.setRepaymentDay(validateDayOfMonth(req.repaymentDay(), "repaymentDay"));
        }
        if (req.includeInNetWorth() != null) {
            account.setIncludeInNetWorth(req.includeInNetWorth());
        }
        if (req.icon() != null && !req.icon().isBlank()) {
            account.setIcon(nonBlankOrDefault(req.icon(), account.getIcon(), 32));
        }
        if (req.color() != null && !req.color().isBlank()) {
            account.setColor(nonBlankOrDefault(req.color(), account.getColor(), 32));
        }
        accounts.updateById(account);
        return AccountResponse.from(accounts.selectById(id));
    }

    @Transactional
    public void deleteAccount(long id) {
        LedgerAccount account = accounts.findActiveByIdForUpdate(id);
        if (account == null) {
            throw notFound("Account not found: " + id);
        }
        if (transactions.countActiveByAccount(id) > 0) {
            throw badRequest("该账户下已有记账流水，请先迁移或删除关联流水后再删除账户");
        }
        accounts.softDelete(id);
    }

    @Transactional
    public CategoryResponse createCategory(CreateCategoryRequest req) {
        if (req == null || req.name() == null || req.name().isBlank()) {
            throw badRequest("Category name is required");
        }
        Kind kind = parseCategoryKind(req.kind());
        if (req.parentId() != null) {
            LedgerCategory parent = categories.findActiveById(req.parentId());
            if (parent == null || parent.getKind() != kind) {
                throw badRequest("Parent category not found or kind mismatch");
            }
        }
        LedgerCategory cat = new LedgerCategory();
        cat.setParentId(req.parentId());
        cat.setKind(kind);
        cat.setName(req.name().trim());
        cat.setIcon(nonBlankOrDefault(req.icon(), "tag", 32));
        cat.setColor(nonBlankOrDefault(req.color(), "#34509e", 32));
        cat.setSortOrder(categories.findActiveCategories().size() + 1);
        categories.insert(cat);
        return CategoryResponse.from(categories.selectById(cat.getId()));
    }

    @Transactional
    public void deleteCategory(long id) {
        LedgerCategory cat = categories.findActiveById(id);
        if (cat == null) {
            throw notFound("Category not found: " + id);
        }
        categories.softDelete(id);
    }

    @Transactional
    public BudgetResponse upsertBudget(UpsertBudgetRequest req) {
        if (req == null || req.amountCents() == null || req.amountCents() < 0) {
            throw badRequest("Budget amountCents must be >= 0");
        }
        LedgerBook book = resolveBook(req.bookId());
        String monthKey = normalizeBudgetMonthKey(req.monthKey());
        if (req.categoryId() != null && categories.findActiveById(req.categoryId()) == null) {
            throw badRequest("Category not found: " + req.categoryId());
        }

        LedgerBudget existing = budgets.findByScope(book.getId(), monthKey, req.categoryId());
        if (existing == null) {
            LedgerBudget created = new LedgerBudget();
            created.setBookId(book.getId());
            created.setCategoryId(req.categoryId());
            created.setMonthKey(monthKey);
            created.setAmountCents(req.amountCents());
            budgets.insert(created);
            return BudgetResponse.from(budgets.selectById(created.getId()));
        }

        existing.setAmountCents(req.amountCents());
        budgets.updateById(existing);
        return BudgetResponse.from(budgets.selectById(existing.getId()));
    }

    private ValidatedTx validateTransactionInput(
            Long bookId,
            String typeRaw,
            Long amountCents,
            Long feeCentsRaw,
            Long categoryId,
            Long accountId,
            Long targetAccountId,
            String occurredDateRaw,
            String occurredAtRaw,
            String merchantRaw,
            String noteRaw,
            List<String> tagsRaw,
            String reimburseRaw) {

        LedgerBook book = resolveBook(bookId);
        TxType type = parseTxType(typeRaw);
        if (amountCents == null || amountCents <= 0) {
            throw badRequest("amountCents must be > 0");
        }
        long feeCents = feeCentsRaw == null ? 0L : feeCentsRaw;
        if (feeCents < 0) {
            throw badRequest("feeCents must be >= 0");
        }
        if (accountId == null || accounts.findActiveById(accountId) == null) {
            throw badRequest("Valid accountId is required");
        }

        Long normalizedCategoryId = null;
        Long normalizedTargetAccountId = null;
        if (type == TxType.TRANSFER) {
            if (targetAccountId == null || accounts.findActiveById(targetAccountId) == null) {
                throw badRequest("Valid targetAccountId is required for TRANSFER");
            }
            if (Objects.equals(accountId, targetAccountId)) {
                throw badRequest("Source and target account cannot be the same");
            }
            normalizedTargetAccountId = targetAccountId;
        } else {
            if (categoryId == null) {
                throw badRequest("categoryId is required for EXPENSE and INCOME");
            }
            LedgerCategory cat = categories.findActiveById(categoryId);
            if (cat == null) {
                throw badRequest("Category not found: " + categoryId);
            }
            if ((type == TxType.EXPENSE && cat.getKind() != Kind.EXPENSE)
                    || (type == TxType.INCOME && cat.getKind() != Kind.INCOME)) {
                throw badRequest("Category kind does not match transaction type");
            }
            normalizedCategoryId = categoryId;
        }

        LocalDate occurredDate = parseDateOrToday(occurredDateRaw);
        Instant occurredAt = parseInstantOrNow(occurredAtRaw);
        ReimburseStatus reimburseStatus = parseReimburseStatus(reimburseRaw);

        String merchant = trimToNull(merchantRaw, 150);
        String note = trimToNull(noteRaw, 500);
        List<String> tags = normalizeTags(tagsRaw);

        return new ValidatedTx(
                book.getId(), type, amountCents, feeCents,
                normalizedCategoryId, accountId, normalizedTargetAccountId,
                occurredDate, occurredAt, merchant, note, tags, reimburseStatus);
    }

    /**
     * sign = 1 表示应用该流水对账户余额的影响；sign = -1 表示回滚该流水的余额影响。
     */
    private void applyBalanceEffect(LedgerTransaction tx, int sign) {
        long amount = tx.getAmountCents();
        long fee = tx.getFeeCents();
        switch (tx.getType()) {
            case EXPENSE -> accounts.addBalance(tx.getAccountId(), sign * -(amount + fee));
            case INCOME -> accounts.addBalance(tx.getAccountId(), sign * (amount - fee));
            case TRANSFER -> {
                accounts.addBalance(tx.getAccountId(), sign * -(amount + fee));
                if (tx.getTargetAccountId() != null) {
                    accounts.addBalance(tx.getTargetAccountId(), sign * amount);
                }
            }
        }
    }

    private LedgerBook resolveBook(Long bookId) {
        if (bookId != null) {
            LedgerBook found = books.findActiveById(bookId);
            if (found == null) {
                throw notFound("Book not found: " + bookId);
            }
            return found;
        }
        List<LedgerBook> all = books.findActiveBooks();
        if (all.isEmpty()) {
            throw notFound("No active ledger book found");
        }
        return all.getFirst();
    }

    private long resolveMonthlyBudgetCents(long bookId, String monthKey) {
        LedgerBudget specific = budgets.findByScope(bookId, monthKey, null);
        if (specific != null) {
            return specific.getAmountCents();
        }
        LedgerBudget fallback = budgets.findByScope(bookId, "DEFAULT", null);
        return fallback != null ? fallback.getAmountCents() : 0L;
    }

    private YearMonth parseYearMonthOrDefault(String monthKey) {
        if (monthKey == null || monthKey.isBlank()) {
            return YearMonth.now(zoneId);
        }
        try {
            return YearMonth.parse(monthKey.trim());
        } catch (DateTimeParseException ex) {
            throw badRequest("month must be yyyy-MM");
        }
    }

    private String normalizeBudgetMonthKey(String monthKey) {
        if (monthKey == null || monthKey.isBlank() || "DEFAULT".equalsIgnoreCase(monthKey.trim())) {
            return "DEFAULT";
        }
        return parseYearMonthOrDefault(monthKey).toString();
    }

    private LocalDate parseDateOrToday(String value) {
        if (value == null || value.isBlank()) {
            return LocalDate.now(zoneId);
        }
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException ex) {
            throw badRequest("occurredDate must be yyyy-MM-dd");
        }
    }

    private Instant parseInstantOrNow(String value) {
        if (value == null || value.isBlank()) {
            return Instant.now();
        }
        try {
            return Instant.parse(value.trim());
        } catch (DateTimeParseException ex) {
            throw badRequest("occurredAt must be an ISO-8601 instant");
        }
    }

    private static String normalizeOperationId(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        try {
            return UUID.fromString(trimmed).toString();
        } catch (IllegalArgumentException ex) {
            throw badRequest("operationId must be a valid UUID");
        }
    }

    private static TxType parseTxType(String value) {
        if (value == null || value.isBlank()) {
            throw badRequest("type is required");
        }
        try {
            return TxType.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw badRequest("Unsupported transaction type: " + value);
        }
    }

    private static AccountType parseAccountType(String value) {
        if (value == null || value.isBlank()) {
            throw badRequest("Account type is required");
        }
        try {
            return AccountType.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw badRequest("Unsupported account type: " + value);
        }
    }

    private static Kind parseCategoryKind(String value) {
        if (value == null || value.isBlank()) {
            throw badRequest("Category kind is required");
        }
        try {
            return Kind.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw badRequest("Unsupported category kind: " + value);
        }
    }

    private static ReimburseStatus parseReimburseStatus(String value) {
        if (value == null || value.isBlank()) {
            return ReimburseStatus.NONE;
        }
        try {
            return ReimburseStatus.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw badRequest("Unsupported reimburseStatus: " + value);
        }
    }

    private static Integer validateDayOfMonth(Integer day, String field) {
        if (day == null) {
            return null;
        }
        if (day < 1 || day > 31) {
            throw badRequest(field + " must be between 1 and 31");
        }
        return day;
    }

    private static String nonBlankOrDefault(String value, String fallback, int maxLen) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        String trimmed = value.trim();
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }

    private static String trimToNull(String value, int maxLen) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > maxLen) {
            throw badRequest("Text exceeds max length " + maxLen);
        }
        return trimmed;
    }

    private static List<String> normalizeTags(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        List<String> result = new ArrayList<>();
        for (String tag : raw) {
            if (tag != null) {
                String clean = tag.trim().replace(",", " ");
                if (!clean.isEmpty() && !result.contains(clean)) {
                    result.add(clean);
                }
            }
        }
        return result;
    }

    private static String encodeTags(List<String> tags) {
        if (tags == null || tags.isEmpty()) {
            return null;
        }
        String joined = String.join(",", tags);
        return joined.length() > 500 ? joined.substring(0, 500) : joined;
    }

    private static List<String> decodeTags(String tagsJson) {
        if (tagsJson == null || tagsJson.isBlank()) {
            return List.of();
        }
        List<String> result = new ArrayList<>();
        for (String part : tagsJson.split(",")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                result.add(trimmed);
            }
        }
        return result;
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException notFound(String message) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
    }

    private record ValidatedTx(
            long bookId,
            TxType type,
            long amountCents,
            long feeCents,
            Long categoryId,
            long accountId,
            Long targetAccountId,
            LocalDate occurredDate,
            Instant occurredAt,
            String merchant,
            String note,
            List<String> tags,
            ReimburseStatus reimburseStatus) {
    }

    public record BootstrapResponse(
            List<BookResponse> books,
            List<AccountResponse> accounts,
            List<CategoryResponse> categories,
            List<BudgetResponse> budgets) {
    }

    public record BookResponse(long id, String name, String currency, boolean isDefault, int sortOrder) {
        static BookResponse from(LedgerBook b) {
            return new BookResponse(b.getId(), b.getName(), b.getCurrency(), Boolean.TRUE.equals(b.getIsDefault()), b.getSortOrder());
        }
    }

    public record AccountResponse(
            long id,
            String name,
            String type,
            long balanceCents,
            Long creditLimitCents,
            Integer billingDay,
            Integer repaymentDay,
            boolean includeInNetWorth,
            String icon,
            String color,
            int sortOrder) {
        static AccountResponse from(LedgerAccount a) {
            return new AccountResponse(
                    a.getId(), a.getName(), a.getType().name(), a.getBalanceCents(),
                    a.getCreditLimitCents(), a.getBillingDay(), a.getRepaymentDay(),
                    Boolean.TRUE.equals(a.getIncludeInNetWorth()), a.getIcon(), a.getColor(), a.getSortOrder());
        }
    }

    public record CategoryResponse(
            long id,
            Long parentId,
            String kind,
            String name,
            String icon,
            String color,
            int sortOrder) {
        static CategoryResponse from(LedgerCategory c) {
            return new CategoryResponse(c.getId(), c.getParentId(), c.getKind().name(), c.getName(), c.getIcon(), c.getColor(), c.getSortOrder());
        }
    }

    public record BudgetResponse(long id, long bookId, Long categoryId, String monthKey, long amountCents) {
        static BudgetResponse from(LedgerBudget b) {
            return new BudgetResponse(b.getId(), b.getBookId(), b.getCategoryId(), b.getMonthKey(), b.getAmountCents());
        }
    }

    public record TransactionResponse(
            long id,
            String operationId,
            long bookId,
            String type,
            long amountCents,
            long feeCents,
            Long categoryId,
            long accountId,
            Long targetAccountId,
            String occurredDate,
            String occurredAt,
            String merchant,
            String note,
            List<String> tags,
            String reimburseStatus) {
        static TransactionResponse from(LedgerTransaction t) {
            return new TransactionResponse(
                    t.getId(),
                    t.getOperationId(),
                    t.getBookId(),
                    t.getType().name(),
                    t.getAmountCents(),
                    t.getFeeCents(),
                    t.getCategoryId(),
                    t.getAccountId(),
                    t.getTargetAccountId(),
                    t.getOccurredDate().toString(),
                    t.getOccurredAt().toString(),
                    t.getMerchant(),
                    t.getNote(),
                    decodeTags(t.getTagsJson()),
                    t.getReimburseStatus().name());
        }
    }

    public record MonthSummary(long expenseCents, long incomeCents, long netCents, long budgetCents) {
    }

    public record TransactionsPageResponse(
            long bookId,
            String month,
            List<TransactionResponse> transactions,
            MonthSummary summary) {
    }

    public record CreateTransactionRequest(
            String operationId,
            Long bookId,
            String type,
            Long amountCents,
            Long feeCents,
            Long categoryId,
            Long accountId,
            Long targetAccountId,
            String occurredDate,
            String occurredAt,
            String merchant,
            String note,
            List<String> tags,
            String reimburseStatus) {
    }

    public record UpdateTransactionRequest(
            Long bookId,
            String type,
            Long amountCents,
            Long feeCents,
            Long categoryId,
            Long accountId,
            Long targetAccountId,
            String occurredDate,
            String occurredAt,
            String merchant,
            String note,
            List<String> tags,
            String reimburseStatus) {
    }

    public record CreateBookRequest(String name, String currency) {
    }

    public record AccountRequest(
            String name,
            String type,
            Long balanceCents,
            Long creditLimitCents,
            Integer billingDay,
            Integer repaymentDay,
            Boolean includeInNetWorth,
            String icon,
            String color) {
    }

    public record CreateCategoryRequest(Long parentId, String kind, String name, String icon, String color) {
    }

    public record UpsertBudgetRequest(Long bookId, String monthKey, Long categoryId, Long amountCents) {
    }
}
