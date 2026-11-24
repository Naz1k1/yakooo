package com.yakooo.backend.task;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;

import com.yakooo.backend.task.mapper.TaskAttachmentMapper;
import com.yakooo.backend.task.mapper.TaskMapper;
import com.yakooo.backend.task.mapper.TaskRecurrenceMapper;
import com.yakooo.backend.task.mapper.TaskStepMapper;
import com.yakooo.backend.task.mapper.TaskTagMapper;
import com.yakooo.backend.task.model.Task;
import com.yakooo.backend.task.model.TaskRecurrence;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
public class TaskPersistenceService {

    private final TaskMapper tasks;
    private final TaskRecurrenceMapper recurrences;
    private final TaskStepMapper steps;
    private final TaskTagMapper tags;
    private final TaskAttachmentMapper attachments;
    private final JsonMapper jsonMapper;
    private final ZoneId zoneId;

    public TaskPersistenceService(TaskMapper tasks, TaskRecurrenceMapper recurrences, TaskStepMapper steps,
            TaskTagMapper tags, TaskAttachmentMapper attachments, JsonMapper jsonMapper,
            @Value("${app.tasks.zone-id}") String zoneId) {
        this.tasks = tasks;
        this.recurrences = recurrences;
        this.steps = steps;
        this.tags = tags;
        this.attachments = attachments;
        this.jsonMapper = jsonMapper;
        this.zoneId = ZoneId.of(zoneId);
    }

    LocalDate currentDay() {
        return LocalDate.now(zoneId);
    }

    public List<Task> findMyDay() {
        LocalDate day = currentDay();
        return tasks.findMyDay(day, day.atStartOfDay(zoneId).toInstant());
    }

    boolean isInMyDay(long taskId, LocalDate day) {
        return tasks.isInMyDay(taskId, day, day.atStartOfDay(zoneId).toInstant());
    }

    public List<Task> findMyDaySuggestions() {
        LocalDate day = currentDay();
        return tasks.findMyDaySuggestions(day, day.minusDays(1));
    }

    @Transactional
    public boolean complete(long taskId) {
        Task task = tasks.findActiveByIdForUpdate(taskId);
        return task != null && completeLockedTask(task, null);
    }

    boolean completeLockedTask(Task task, Instant recordedAt) {
        boolean newlyCompleted = task.getCompletedAt() == null;
        if (!newlyCompleted && recordedAt == null) {
            return false;
        }

        long taskId = task.getId();
        Instant completedAt = recordedAt == null ? Instant.now() : recordedAt;
        // MySQL DATETIME(6) stores microseconds. Keep the remaining nanoseconds for sync.
        int nanoRemainder = completedAt.getNano() % 1_000;
        tasks.markCompleted(taskId, completedAt.minusNanos(nanoRemainder), nanoRemainder);
        if (newlyCompleted && task.getRecurrenceId() != null) {
            int nextOccurrenceNo = Math.incrementExact(task.getOccurrenceNo());
            if (!tasks.hasOccurrence(task.getRecurrenceId(), nextOccurrenceNo)) {
                Task next = nextOccurrence(task, nextOccurrenceNo);
                tasks.insert(next);
                steps.copyForOccurrence(taskId, next.getId());
                tags.copyForOccurrence(taskId, next.getId());
                attachments.copyForOccurrence(taskId, next.getId());
            }
        }
        return newlyCompleted;
    }

    private Task nextOccurrence(Task task, int number) {
        TaskRecurrence rule = recurrences.selectById(task.getRecurrenceId());
        LocalDate nextDueDate = RecurrenceSchedule.nextDueDate(rule, task.getDueDate(), jsonMapper);

        Task next = new Task();
        next.setListId(task.getListId());
        next.setTitle(task.getTitle());
        next.setNotes(task.getNotes());
        next.setIsImportant(task.getIsImportant());
        next.setSortOrder(task.getSortOrder());
        next.setDueDate(nextDueDate);
        next.setRecurrenceId(task.getRecurrenceId());
        next.setOccurrenceNo(number);
        if (task.getRemindAt() != null) {
            long days = ChronoUnit.DAYS.between(task.getDueDate(), nextDueDate);
            next.setRemindAt(task.getRemindAt().atZone(zoneId).plusDays(days).toInstant());
        }
        return next;
    }
}
