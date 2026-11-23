package com.yakooo.backend.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.task.model.TaskStep;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface TaskStepMapper extends BaseMapper<TaskStep> {

    @Insert("""
            INSERT INTO task_steps (task_id, title, sort_order)
            SELECT #{nextId}, title, sort_order FROM task_steps WHERE task_id = #{sourceId}
            """)
    int copyForOccurrence(@Param("sourceId") long sourceId, @Param("nextId") long nextId);
}
