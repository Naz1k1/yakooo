package com.yakooo.backend.task;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;

import com.yakooo.backend.task.mapper.SyncMapper;
import com.yakooo.backend.task.mapper.TaskListMapper;
import com.yakooo.backend.task.mapper.TaskMapper;
import com.yakooo.backend.task.mapper.TaskMyDayMapper;
import com.yakooo.backend.task.mapper.TaskStepMapper;
import com.yakooo.backend.task.model.Task;
import com.yakooo.backend.task.model.TaskList;
import com.yakooo.backend.task.model.TaskStep;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SyncApiService {

    private final SyncMapper sync;
    private final TaskListMapper lists;
    private final TaskMapper tasks;
    private final TaskMyDayMapper myDay;
    private final TaskStepMapper steps;
    private final TaskApiService taskApi;

    public SyncApiService(SyncMapper sync, TaskListMapper lists, TaskMapper tasks, TaskMyDayMapper myDay,
            TaskStepMapper steps, TaskApiService taskApi) {
        this.sync = sync;
        this.lists = lists;
        this.tasks = tasks;
        this.myDay = myDay;
        this.steps = steps;
        this.taskApi = taskApi;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Snapshot snapshot() {
        String serverId = sync.findServerId();
        List<SnapshotList> activeLists = lists.findActiveLists().stream().map(SnapshotList::fromList).toList();
        List<SnapshotTask> activeTasks = tasks.findActiveTasks().stream().map(SnapshotTask::fromTask).toList();
        List<SnapshotMyDay> activeMyDay = myDay.findActiveEntries().stream().map(SnapshotMyDay::fromEntry).toList();
        List<SnapshotStep> activeSteps = steps.findActiveSteps().stream().map(SnapshotStep::fromStep).toList();
        return new Snapshot(serverId, activeLists, activeTasks, activeMyDay, activeSteps);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MutationResult mutate(SyncMutation mutation) {
        if (!mutation.serverId().equals(sync.findServerId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Mutation belongs to a different sync server");
        }

        String operationId = mutation.operationId();
        byte[] requestHash = mutation.requestHash();
        sync.reserve(operationId, requestHash);
        SyncMapper.Operation operation = sync.findOperationForUpdate(operationId);
        if (!Arrays.equals(requestHash, operation.requestHash())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Operation ID already used for a different mutation");
        }
        if (operation.resourceId() != null) {
            return new MutationResult(operationId, operation.resourceId());
        }

        long resourceId = mutation.apply(taskApi);
        sync.saveResult(operationId, resourceId);
        return new MutationResult(operationId, resourceId);
    }

    public record Snapshot(String serverId, List<SnapshotList> lists, List<SnapshotTask> tasks,
            List<SnapshotMyDay> myDay, List<SnapshotStep> steps) {
    }

    public record SnapshotList(long id, String name, TaskList.Kind kind, int sortOrder) {
        private static SnapshotList fromList(TaskList list) {
            return new SnapshotList(list.getId(), list.getName(), list.getKind(), list.getSortOrder());
        }
    }

    public record SnapshotTask(long id, long listId, String title, String notes, boolean important,
            String dueDate, String remindAt, String completedAt, boolean recurring, String status, int sortOrder) {
        private static SnapshotTask fromTask(Task task) {
            Instant completedAt = task.getCompletedAt();
            return new SnapshotTask(task.getId(), task.getListId(), task.getTitle(), task.getNotes(),
                    Boolean.TRUE.equals(task.getIsImportant()), Objects.toString(task.getDueDate(), null),
                    Objects.toString(task.getRemindAt(), null),
                    completedAt == null ? null : completedAt.plusNanos(task.getCompletedAtNanoRemainder()).toString(),
                    task.getRecurrenceId() != null, task.getStatus(), task.getSortOrder());
        }
    }

    public record SnapshotMyDay(long taskId, String day, boolean included) {
        private static SnapshotMyDay fromEntry(TaskMyDayMapper.Entry entry) {
            return new SnapshotMyDay(entry.taskId(), entry.day().toString(), entry.included());
        }
    }

    public record SnapshotStep(long id, long taskId, String title, int sortOrder, String completedAt) {
        private static SnapshotStep fromStep(TaskStep step) {
            Instant completedAt = step.getCompletedAt();
            return new SnapshotStep(step.getId(), step.getTaskId(), step.getTitle(), step.getSortOrder(),
                    completedAt == null ? null : completedAt.toString());
        }
    }

    public record MutationResult(String operationId, long resourceId) {
    }
}
