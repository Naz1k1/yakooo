package com.yakooo.backend.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.task.model.Tag;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface TagMapper extends BaseMapper<Tag> {
}
