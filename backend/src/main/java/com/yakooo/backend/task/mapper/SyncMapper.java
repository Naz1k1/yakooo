package com.yakooo.backend.task.mapper;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface SyncMapper {

    @Select("SELECT server_id FROM sync_server WHERE id = 1")
    String findServerId();

    @Insert("""
            INSERT INTO sync_mutations (operation_id, request_hash)
            VALUES (#{operationId}, #{requestHash})
            ON DUPLICATE KEY UPDATE operation_id = operation_id
            """)
    void reserve(@Param("operationId") String operationId, @Param("requestHash") byte[] requestHash);

    @Select("""
            SELECT request_hash, resource_id
            FROM sync_mutations
            WHERE operation_id = #{operationId}
            FOR UPDATE
            """)
    Operation findOperationForUpdate(@Param("operationId") String operationId);

    @Update("UPDATE sync_mutations SET resource_id = #{resourceId} WHERE operation_id = #{operationId}")
    void saveResult(@Param("operationId") String operationId, @Param("resourceId") long resourceId);

    record Operation(byte[] requestHash, Long resourceId) {
    }
}
