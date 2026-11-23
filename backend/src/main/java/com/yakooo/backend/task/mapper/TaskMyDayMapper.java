package com.yakooo.backend.task.mapper;

import java.time.LocalDate;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface TaskMyDayMapper {

    enum Action {
        INCLUDE, EXCLUDE
    }

    @Insert("""
            INSERT INTO task_my_day (task_id, day, action)
            VALUES (#{taskId}, #{day}, #{action})
            ON DUPLICATE KEY UPDATE action = #{action}
            """)
    int setAction(@Param("taskId") long taskId, @Param("day") LocalDate day, @Param("action") Action action);
}
