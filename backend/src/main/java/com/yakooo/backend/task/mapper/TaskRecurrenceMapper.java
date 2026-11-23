package com.yakooo.backend.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.task.model.TaskRecurrence;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface TaskRecurrenceMapper extends BaseMapper<TaskRecurrence> {
}
