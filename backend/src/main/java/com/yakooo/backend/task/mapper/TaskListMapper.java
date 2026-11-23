package com.yakooo.backend.task.mapper;

import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.task.model.TaskList;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface TaskListMapper extends BaseMapper<TaskList> {

    @Select("SELECT * FROM task_lists WHERE default_slot = 1")
    TaskList findDefaultList();

    @Select("SELECT * FROM task_lists WHERE deleted_at IS NULL ORDER BY default_slot DESC, sort_order, id")
    List<TaskList> findActiveLists();

    @Select("SELECT * FROM task_lists WHERE id = #{id} AND deleted_at IS NULL FOR SHARE")
    TaskList findActiveByIdForShare(@Param("id") long id);

    @Update("""
            UPDATE task_lists SET deleted_at = UTC_TIMESTAMP(6)
            WHERE id = #{id} AND kind = 'CUSTOM' AND deleted_at IS NULL
            """)
    int softDelete(@Param("id") long id);

    @Update("""
            UPDATE task_lists SET deleted_at = NULL
            WHERE id = #{id} AND deleted_at IS NOT NULL
            """)
    int restore(@Param("id") long id);
}
