package com.yakooo.backend.ledger.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.ledger.model.LedgerBook;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface LedgerBookMapper extends BaseMapper<LedgerBook> {

    @Select("SELECT * FROM ledger_books WHERE deleted_at IS NULL ORDER BY is_default DESC, sort_order, id")
    List<LedgerBook> findActiveBooks();

    @Select("SELECT * FROM ledger_books WHERE id = #{id} AND deleted_at IS NULL")
    LedgerBook findActiveById(@Param("id") long id);
}
