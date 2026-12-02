package com.yakooo.backend.ledger;

import com.yakooo.backend.ledger.LedgerApiService.AccountRequest;
import com.yakooo.backend.ledger.LedgerApiService.AccountResponse;
import com.yakooo.backend.ledger.LedgerApiService.BookResponse;
import com.yakooo.backend.ledger.LedgerApiService.BootstrapResponse;
import com.yakooo.backend.ledger.LedgerApiService.BudgetResponse;
import com.yakooo.backend.ledger.LedgerApiService.CategoryResponse;
import com.yakooo.backend.ledger.LedgerApiService.CreateBookRequest;
import com.yakooo.backend.ledger.LedgerApiService.CreateCategoryRequest;
import com.yakooo.backend.ledger.LedgerApiService.CreateTransactionRequest;
import com.yakooo.backend.ledger.LedgerApiService.TransactionResponse;
import com.yakooo.backend.ledger.LedgerApiService.TransactionsPageResponse;
import com.yakooo.backend.ledger.LedgerApiService.UpdateTransactionRequest;
import com.yakooo.backend.ledger.LedgerApiService.UpsertBudgetRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 记账模块 REST 控制器，同时服务 Web 端与未来移动端客户端。
 */
@RestController
@RequestMapping("/api/v1/ledger")
public class LedgerController {

    private final LedgerApiService service;

    public LedgerController(LedgerApiService service) {
        this.service = service;
    }

    @GetMapping("/bootstrap")
    public BootstrapResponse bootstrap() {
        return service.bootstrap();
    }

    @GetMapping("/transactions")
    public TransactionsPageResponse listTransactions(
            @RequestParam(required = false) Long bookId,
            @RequestParam(required = false) String month) {
        return service.listTransactions(bookId, month);
    }

    @PostMapping("/transactions")
    @ResponseStatus(HttpStatus.CREATED)
    public TransactionResponse createTransaction(@RequestBody CreateTransactionRequest request) {
        return service.createTransaction(request);
    }

    @PutMapping("/transactions/{id}")
    public TransactionResponse updateTransaction(
            @PathVariable long id,
            @RequestBody UpdateTransactionRequest request) {
        return service.updateTransaction(id, request);
    }

    @DeleteMapping("/transactions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTransaction(@PathVariable long id) {
        service.deleteTransaction(id);
    }

    @PostMapping("/books")
    @ResponseStatus(HttpStatus.CREATED)
    public BookResponse createBook(@RequestBody CreateBookRequest request) {
        return service.createBook(request);
    }

    @PostMapping("/accounts")
    @ResponseStatus(HttpStatus.CREATED)
    public AccountResponse createAccount(@RequestBody AccountRequest request) {
        return service.createAccount(request);
    }

    @PutMapping("/accounts/{id}")
    public AccountResponse updateAccount(@PathVariable long id, @RequestBody AccountRequest request) {
        return service.updateAccount(id, request);
    }

    @DeleteMapping("/accounts/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAccount(@PathVariable long id) {
        service.deleteAccount(id);
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryResponse createCategory(@RequestBody CreateCategoryRequest request) {
        return service.createCategory(request);
    }

    @DeleteMapping("/categories/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCategory(@PathVariable long id) {
        service.deleteCategory(id);
    }

    @PutMapping("/budgets")
    public BudgetResponse upsertBudget(@RequestBody UpsertBudgetRequest request) {
        return service.upsertBudget(request);
    }
}
