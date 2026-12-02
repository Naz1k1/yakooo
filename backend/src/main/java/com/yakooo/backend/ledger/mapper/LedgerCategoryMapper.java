package com.yakooo.backend.ledger.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.ledger.model.LedgerCategory;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface LedgerCategoryMapper extends BaseMapper<LedgerCategory> {

    @Select("SELECT * FROM ledger_categories WHERE deleted_at IS NULL ORDER BY kind, parent_id IS NOT NULL, sort_order, id")
    List<LedgerCategory> findActiveCategories();

    @Select("SELECT * FROM ledger_categories WHERE id = #{id} AND deleted_at IS NULL")
    LedgerCategory findActiveById(@Param("id") long id);

    @Update("""
            UPDATE ledger_categories
            SET deleted_at = UTC_TIMESTAMP(6)
            WHERE id = #{id} AND deleted_at IS NULL
            """)
    int softDelete(@Param("id") long id);
}
