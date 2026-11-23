package com.yakooo.backend.task.mapper;

import java.util.List;

import com.yakooo.backend.task.model.Tag;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface TaskTagMapper {

    @Insert("""
            INSERT INTO task_tags (task_id, tag_id) VALUES (#{taskId}, #{tagId})
            ON DUPLICATE KEY UPDATE tag_id = #{tagId}
            """)
    int attach(@Param("taskId") long taskId, @Param("tagId") long tagId);

    @Delete("DELETE FROM task_tags WHERE task_id = #{taskId} AND tag_id = #{tagId}")
    int detach(@Param("taskId") long taskId, @Param("tagId") long tagId);

    @Select("""
            SELECT tag.* FROM tags tag
            JOIN task_tags tt ON tt.tag_id = tag.id
            WHERE tt.task_id = #{taskId}
            ORDER BY tag.name
            """)
    List<Tag> findForTask(@Param("taskId") long taskId);

    @Insert("""
            INSERT INTO task_tags (task_id, tag_id)
            SELECT #{nextId}, tag_id FROM task_tags WHERE task_id = #{sourceId}
            """)
    int copyForOccurrence(@Param("sourceId") long sourceId, @Param("nextId") long nextId);
}
