package com.yakooo.backend.task.mapper;

import java.time.LocalDate;
import java.util.List;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface TaskMyDayMapper {

    enum Action {
        INCLUDE, EXCLUDE
    }

    @Select("""
            SELECT d.task_id, d.day, d.action = 'INCLUDE' AS included
            FROM task_my_day d
            JOIN tasks t ON t.id = d.task_id
            JOIN task_lists l ON l.id = t.list_id
            WHERE
            """ + TaskMapper.ACTIVE + "ORDER BY d.day, d.task_id")
    List<Entry> findActiveEntries();

    @Insert("""
            INSERT INTO task_my_day (task_id, day, action)
            VALUES (#{taskId}, #{day}, #{action})
            ON DUPLICATE KEY UPDATE action = #{action}
            """)
    int setAction(@Param("taskId") long taskId, @Param("day") LocalDate day, @Param("action") Action action);

    record Entry(long taskId, LocalDate day, boolean included) {
    }
}
