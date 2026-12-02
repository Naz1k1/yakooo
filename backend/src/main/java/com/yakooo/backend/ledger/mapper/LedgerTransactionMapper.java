package com.yakooo.backend.ledger.mapper;

import java.time.LocalDate;
import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.ledger.model.LedgerTransaction;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface LedgerTransactionMapper extends BaseMapper<LedgerTransaction> {

    @Select("SELECT * FROM ledger_transactions WHERE operation_id = #{operationId} LIMIT 1")
    LedgerTransaction findByOperationId(@Param("operationId") String operationId);

    @Select("SELECT * FROM ledger_transactions WHERE id = #{id} AND deleted_at IS NULL FOR UPDATE")
    LedgerTransaction findActiveByIdForUpdate(@Param("id") long id);

    @Select("""
            SELECT * FROM ledger_transactions
            WHERE book_id = #{bookId}
              AND deleted_at IS NULL
              AND occurred_date >= #{startDate}
              AND occurred_date < #{endDate}
            ORDER BY occurred_date DESC, occurred_at DESC, id DESC
            """)
    List<LedgerTransaction> findInBookMonth(
            @Param("bookId") long bookId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    @Select("""
            SELECT COUNT(*) FROM ledger_transactions
            WHERE (account_id = #{accountId} OR target_account_id = #{accountId})
              AND deleted_at IS NULL
            """)
    long countActiveByAccount(@Param("accountId") long accountId);

    @Update("""
            UPDATE ledger_transactions
            SET deleted_at = UTC_TIMESTAMP(6)
            WHERE id = #{id} AND deleted_at IS NULL
            """)
    int softDelete(@Param("id") long id);
}
