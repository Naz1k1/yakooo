package com.yakooo.backend.ledger.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.ledger.model.LedgerAccount;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface LedgerAccountMapper extends BaseMapper<LedgerAccount> {

    @Select("SELECT * FROM ledger_accounts WHERE deleted_at IS NULL ORDER BY sort_order, id")
    List<LedgerAccount> findActiveAccounts();

    @Select("SELECT * FROM ledger_accounts WHERE id = #{id} AND deleted_at IS NULL")
    LedgerAccount findActiveById(@Param("id") long id);

    @Select("SELECT * FROM ledger_accounts WHERE id = #{id} AND deleted_at IS NULL FOR UPDATE")
    LedgerAccount findActiveByIdForUpdate(@Param("id") long id);

    @Update("""
            UPDATE ledger_accounts
            SET balance_cents = balance_cents + #{deltaCents}
            WHERE id = #{id} AND deleted_at IS NULL
            """)
    int addBalance(@Param("id") long id, @Param("deltaCents") long deltaCents);

    @Update("""
            UPDATE ledger_accounts
            SET deleted_at = UTC_TIMESTAMP(6)
            WHERE id = #{id} AND deleted_at IS NULL
            """)
    int softDelete(@Param("id") long id);
}
