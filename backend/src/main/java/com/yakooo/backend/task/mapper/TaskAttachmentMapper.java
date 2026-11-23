package com.yakooo.backend.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.task.model.TaskAttachment;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface TaskAttachmentMapper extends BaseMapper<TaskAttachment> {

    @Insert("""
            INSERT INTO task_attachments (task_id, file_name, storage_key, content_type, size_bytes)
            SELECT #{nextId}, file_name, storage_key, content_type, size_bytes
            FROM task_attachments WHERE task_id = #{sourceId}
            """)
    int copyForOccurrence(@Param("sourceId") long sourceId, @Param("nextId") long nextId);
}
