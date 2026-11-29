package com.yakooo.backend.task.mapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yakooo.backend.task.model.Task;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface TaskMapper extends BaseMapper<Task> {

    String SELECT_TASKS = """
            SELECT t.*
            FROM tasks t
            JOIN task_lists l ON l.id = t.list_id
            """;
    String ACTIVE = "t.deleted_at IS NULL AND l.deleted_at IS NULL\n";
    String TASK_ORDER = "ORDER BY t.completed_at IS NOT NULL, t.sort_order, t.id";
    String SELECT_MY_DAY = SELECT_TASKS + """
            LEFT JOIN task_my_day d ON d.task_id = t.id AND d.day = #{day}
            WHERE
            """ + ACTIVE + """
            AND (d.action = 'INCLUDE' OR (
                d.task_id IS NULL AND t.due_date = #{day}
                AND (t.completed_at IS NULL OR t.completed_at >= #{dayStart})
            ))
            """;

    @Select(SELECT_TASKS + "WHERE " + ACTIVE + "ORDER BY t.list_id, t.sort_order, t.id")
    List<Task> findActiveTasks();

    @Select(SELECT_TASKS + "WHERE " + ACTIVE + "AND t.list_id = #{listId}\n" + TASK_ORDER)
    List<Task> findInList(@Param("listId") long listId);

    @Select(SELECT_TASKS + "WHERE " + ACTIVE + "AND t.is_important = TRUE\n" + TASK_ORDER)
    List<Task> findImportant();

    @Select(SELECT_TASKS + "WHERE " + ACTIVE + """
            AND t.completed_at IS NULL AND (t.due_date IS NOT NULL OR t.remind_at IS NOT NULL)
            ORDER BY COALESCE(t.due_date, t.remind_at), t.sort_order, t.id
            """)
    List<Task> findPlanned();

    @Select(SELECT_MY_DAY + TASK_ORDER)
    List<Task> findMyDay(@Param("day") LocalDate day, @Param("dayStart") Instant dayStart);

    @Select("SELECT EXISTS (" + SELECT_MY_DAY + "AND t.id = #{id})")
    boolean isInMyDay(@Param("id") long id, @Param("day") LocalDate day, @Param("dayStart") Instant dayStart);

    @Select(SELECT_TASKS + """
            LEFT JOIN task_my_day previous ON previous.task_id = t.id AND previous.day = #{previousDay}
            LEFT JOIN task_my_day today ON today.task_id = t.id AND today.day = #{day}
            WHERE
            """ + ACTIVE + """
            AND t.completed_at IS NULL AND today.task_id IS NULL
            AND (t.due_date IS NULL OR t.due_date <> #{day})
            AND (previous.action = 'INCLUDE' OR (previous.task_id IS NULL AND t.due_date = #{previousDay}))
            """ + TASK_ORDER)
    List<Task> findMyDaySuggestions(@Param("day") LocalDate day, @Param("previousDay") LocalDate previousDay);

    @Select(SELECT_TASKS + """
            JOIN task_tags tt ON tt.task_id = t.id
            JOIN tags tag ON tag.id = tt.tag_id
            WHERE
            """ + ACTIVE + "AND tag.name = #{name}\n" + TASK_ORDER)
    List<Task> findByTag(@Param("name") String name);

    @Select(SELECT_TASKS + "WHERE " + ACTIVE + "AND t.id = #{id}\nFOR UPDATE OF t FOR SHARE OF l")
    Task findActiveByIdForUpdate(@Param("id") long id);

    @Update("""
            UPDATE tasks
            SET list_id = #{task.listId}, title = #{task.title}, notes = #{task.notes,jdbcType=VARCHAR},
                due_date = #{task.dueDate,jdbcType=DATE}, is_important = #{task.isImportant}
            WHERE id = #{task.id} AND deleted_at IS NULL
            """)
    void updateDetails(@Param("task") Task task);

    @Update("UPDATE tasks SET due_date = #{dueDate,jdbcType=DATE} WHERE id = #{id} AND deleted_at IS NULL")
    void updateDueDate(@Param("id") long id, @Param("dueDate") LocalDate dueDate);

    @Update("UPDATE tasks SET is_important = #{important} WHERE id = #{id} AND deleted_at IS NULL")
    void updateImportance(@Param("id") long id, @Param("important") boolean important);

    @Update("UPDATE tasks SET status = #{status} WHERE id = #{id} AND deleted_at IS NULL")
    void updateStatus(@Param("id") long id, @Param("status") String status);

    @Update("UPDATE tasks SET sort_order = #{sortOrder} WHERE id = #{id} AND deleted_at IS NULL")
    void updateSortOrder(@Param("id") long id, @Param("sortOrder") int sortOrder);

    @Select("""
            SELECT EXISTS (SELECT 1 FROM tasks WHERE recurrence_id = #{recurrenceId} AND occurrence_no = #{occurrenceNo})
            """)
    boolean hasOccurrence(@Param("recurrenceId") long recurrenceId, @Param("occurrenceNo") int occurrenceNo);

    @Update("""
            UPDATE tasks
            SET completed_at = #{completedAt}, completed_at_nano_remainder = #{nanoRemainder}
            WHERE id = #{id}
            """)
    int markCompleted(@Param("id") long id, @Param("completedAt") Instant completedAt,
            @Param("nanoRemainder") int nanoRemainder);

    @Update("""
            UPDATE tasks t JOIN task_lists l ON l.id = t.list_id
            SET t.completed_at = NULL, t.completed_at_nano_remainder = 0
            WHERE t.id = #{id} AND t.deleted_at IS NULL AND l.deleted_at IS NULL AND t.completed_at IS NOT NULL
            """)
    int reopen(@Param("id") long id);

    @Update("""
            UPDATE tasks t JOIN task_lists l ON l.id = t.list_id
            SET t.deleted_at = UTC_TIMESTAMP(6)
            WHERE t.id = #{id} AND t.deleted_at IS NULL AND l.deleted_at IS NULL
            """)
    int softDelete(@Param("id") long id);

    @Update("""
            UPDATE tasks t JOIN task_lists l ON l.id = t.list_id
            SET t.deleted_at = NULL
            WHERE t.id = #{id} AND t.deleted_at IS NOT NULL AND l.deleted_at IS NULL
            """)
    int restore(@Param("id") long id);
}
