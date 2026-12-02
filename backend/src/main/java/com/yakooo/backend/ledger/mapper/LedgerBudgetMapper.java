package com.yakooo.backend.ledger.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.ledger.model.LedgerBudget;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface LedgerBudgetMapper extends BaseMapper<LedgerBudget> {

    @Select("SELECT * FROM ledger_budgets ORDER BY book_id, month_key, category_id")
    List<LedgerBudget> findAllBudgets();

    @Select("""
            SELECT * FROM ledger_budgets
            WHERE book_id = #{bookId}
              AND month_key = #{monthKey}
              AND ((#{categoryId} IS NULL AND category_id IS NULL) OR category_id = #{categoryId})
            LIMIT 1
            """)
    LedgerBudget findByScope(
            @Param("bookId") long bookId,
            @Param("monthKey") String monthKey,
            @Param("categoryId") Long categoryId);
}
