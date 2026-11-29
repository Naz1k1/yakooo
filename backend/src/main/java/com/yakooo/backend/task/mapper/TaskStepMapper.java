package com.yakooo.backend.task.mapper;

import java.time.Instant;
import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.task.model.TaskStep;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface TaskStepMapper extends BaseMapper<TaskStep> {

    @Insert("""
            INSERT INTO task_steps (task_id, title, sort_order)
            SELECT #{nextId}, title, sort_order FROM task_steps WHERE task_id = #{sourceId}
            """)
    int copyForOccurrence(@Param("sourceId") long sourceId, @Param("nextId") long nextId);

    @Select("""
            SELECT s.*
            FROM task_steps s
            JOIN tasks t ON t.id = s.task_id
            JOIN task_lists l ON l.id = t.list_id
            WHERE t.deleted_at IS NULL AND l.deleted_at IS NULL
            ORDER BY s.task_id, s.sort_order, s.id
            """)
    List<TaskStep> findActiveSteps();

    @Select("SELECT * FROM task_steps WHERE task_id = #{taskId} ORDER BY sort_order, id")
    List<TaskStep> findByTask(@Param("taskId") long taskId);

    @Select("SELECT COALESCE(MAX(sort_order), 0) FROM task_steps WHERE task_id = #{taskId}")
    int maxSortOrder(@Param("taskId") long taskId);

    @Select("SELECT * FROM task_steps WHERE id = #{id}")
    TaskStep findStepById(@Param("id") long id);

    @Update("UPDATE task_steps SET title = #{title} WHERE id = #{id}")
    void updateTitle(@Param("id") long id, @Param("title") String title);

    @Update("UPDATE task_steps SET completed_at = #{completedAt} WHERE id = #{id}")
    void updateCompletion(@Param("id") long id, @Param("completedAt") Instant completedAt);
}
