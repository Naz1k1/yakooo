package com.yakooo.backend.task;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;

import com.yakooo.backend.task.mapper.TaskListMapper;
import com.yakooo.backend.task.mapper.TaskMapper;
import com.yakooo.backend.task.mapper.TaskMyDayMapper;
import com.yakooo.backend.task.mapper.TaskStepMapper;
import com.yakooo.backend.task.model.Task;
import com.yakooo.backend.task.model.TaskList;
import com.yakooo.backend.task.model.TaskStep;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TaskApiService {

    static final String STATUS_TODO = "TODO";
    static final String STATUS_DOING = "DOING";
    static final String STATUS_DONE = "DONE";

    private final TaskListMapper lists;
    private final TaskMapper tasks;
    private final TaskMyDayMapper myDay;
    private final TaskStepMapper steps;
    private final TaskPersistenceService persistence;

    public TaskApiService(TaskListMapper lists, TaskMapper tasks, TaskMyDayMapper myDay, TaskStepMapper steps,
            TaskPersistenceService persistence) {
        this.lists = lists;
        this.tasks = tasks;
        this.myDay = myDay;
        this.steps = steps;
        this.persistence = persistence;
    }

    public List<ListResponse> findLists() {
        return lists.findActiveLists().stream().map(ListResponse::fromList).toList();
    }

    public ListResponse createList(String name) {
        TaskList list = new TaskList();
        list.setName(name);
        list.setKind(TaskList.Kind.CUSTOM);
        lists.insert(list);
        return ListResponse.fromList(list);
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> findTasks(String view, Long listId) {
        if (view != null && listId != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Specify either view or listId");
        }
        if ("my-day".equals(view)) {
            return persistence.findMyDay().stream().map(task -> TaskResponse.fromTask(task, true)).toList();
        }
        if ("my-day-suggestions".equals(view)) {
            return persistence.findMyDaySuggestions().stream().map(task -> TaskResponse.fromTask(task, false)).toList();
        }
        List<Task> matching = switch (view) {
            case null -> tasks.findInList(requireList(listId).getId());
            case "important" -> tasks.findImportant();
            case "planned" -> tasks.findPlanned();
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown task view");
        };
        if (matching.isEmpty()) {
            return List.of();
        }
        Set<Long> myDayIds = persistence.findMyDay().stream().map(Task::getId).collect(Collectors.toSet());
        return matching.stream().map(task -> TaskResponse.fromTask(task, myDayIds.contains(task.getId()))).toList();
    }

    @Transactional
    public TaskResponse createTask(TaskDetails details, boolean includeInMyDay) {
        Task task = new Task();
        applyDetails(task, details);
        tasks.insert(task);
        LocalDate day = persistence.currentDay();
        if (includeInMyDay) {
            myDay.setAction(task.getId(), day, TaskMyDayMapper.Action.INCLUDE);
        }
        return TaskResponse.fromTask(task, persistence.isInMyDay(task.getId(), day));
    }

    @Transactional
    public TaskResponse editTask(long id, TaskDetails details) {
        Task task = requireActiveTask(id);
        updateDetails(task, details);
        return TaskResponse.fromTask(task, persistence.isInMyDay(id, persistence.currentDay()));
    }

    @Transactional
    public void patchTask(long id, UnaryOperator<TaskDetails> patch) {
        Task task = requireActiveTask(id);
        TaskDetails current = new TaskDetails(task.getListId(), task.getTitle(), task.getNotes(), task.getDueDate(),
                Boolean.TRUE.equals(task.getIsImportant()));
        updateDetails(task, patch.apply(current));
    }

    @Transactional
    public void setDueDate(long id, LocalDate dueDate) {
        Task task = requireActiveTask(id);
        validateDueDate(task, dueDate);
        tasks.updateDueDate(id, dueDate);
    }

    @Transactional
    public void setCompletion(long id, boolean completed) {
        setCompletion(id, completed, null);
    }

    @Transactional
    public void setCompletion(long id, boolean completed, Instant completedAt) {
        Task task = requireActiveTask(id);
        if (completed) {
            persistence.completeLockedTask(task, completedAt);
            tasks.updateStatus(id, STATUS_DONE);
        } else if (task.getCompletedAt() != null) {
            tasks.reopen(id);
            tasks.updateStatus(id, STATUS_TODO);
        }
    }

    @Transactional
    public void setStatus(long id, String status, Instant completedAt) {
        Task task = requireActiveTask(id);
        if (STATUS_DONE.equals(status)) {
            if (task.getCompletedAt() == null) {
                persistence.completeLockedTask(task, completedAt);
            }
            tasks.updateStatus(id, STATUS_DONE);
        } else {
            if (task.getCompletedAt() != null) {
                tasks.reopen(id);
            }
            tasks.updateStatus(id, status);
        }
    }

    @Transactional
    public void setSortOrder(long id, int sortOrder) {
        requireActiveTask(id);
        tasks.updateSortOrder(id, sortOrder);
    }

    @Transactional
    public long createStep(long taskId, String title) {
        requireActiveTask(taskId);
        TaskStep step = new TaskStep();
        step.setTaskId(taskId);
        step.setTitle(title);
        step.setSortOrder(steps.maxSortOrder(taskId) + 1);
        steps.insert(step);
        return step.getId();
    }

    @Transactional
    public void editStep(long taskId, long stepId, String title) {
        requireStep(taskId, stepId);
        steps.updateTitle(stepId, title);
    }

    @Transactional
    public void setStepCompletion(long taskId, long stepId, boolean completed, Instant completedAt) {
        requireStep(taskId, stepId);
        Instant value = null;
        if (completed) {
            value = (completedAt == null ? Instant.now() : completedAt).truncatedTo(ChronoUnit.MICROS);
        }
        steps.updateCompletion(stepId, value);
    }

    @Transactional
    public void deleteStep(long taskId, long stepId) {
        requireStep(taskId, stepId);
        steps.deleteById(stepId);
    }

    private TaskStep requireStep(long taskId, long stepId) {
        requireActiveTask(taskId);
        TaskStep step = steps.findStepById(stepId);
        if (step == null || step.getTaskId() != taskId) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Task step not found");
        }
        return step;
    }

    @Transactional
    public void setMyDay(long id, boolean included) {
        setMyDay(id, null, included);
    }

    @Transactional
    public void setMyDay(long id, LocalDate day, boolean included) {
        requireActiveTask(id);
        myDay.setAction(id, day == null ? persistence.currentDay() : day,
                included ? TaskMyDayMapper.Action.INCLUDE : TaskMyDayMapper.Action.EXCLUDE);
    }

    @Transactional
    public void setImportance(long id, boolean important) {
        requireActiveTask(id);
        tasks.updateImportance(id, important);
    }

    public void deleteTask(long id) {
        if (tasks.softDelete(id) == 0) {
            throw taskNotFound();
        }
    }

    private TaskList requireList(Long id) {
        TaskList list = id == null ? lists.findDefaultList() : lists.selectById(id);
        if (list == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "List not found");
        }
        return list;
    }

    private void updateDetails(Task task, TaskDetails details) {
        validateDueDate(task, details.dueDate());
        applyDetails(task, details);
        tasks.updateDetails(task);
    }

    private void applyDetails(Task task, TaskDetails details) {
        TaskList list = details.listId() == null ? lists.findDefaultList() : lists.findActiveByIdForShare(details.listId());
        if (list == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "List not found");
        }
        task.setListId(list.getId());
        task.setTitle(details.title());
        task.setNotes(details.notes());
        task.setDueDate(details.dueDate());
        task.setIsImportant(details.important());
    }

    private static void validateDueDate(Task task, LocalDate dueDate) {
        if (task.getRecurrenceId() != null && dueDate == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A repeating task requires a due date");
        }
    }

    private Task requireActiveTask(long id) {
        Task task = tasks.findActiveByIdForUpdate(id);
        if (task == null) {
            throw taskNotFound();
        }
        return task;
    }

    private static ResponseStatusException taskNotFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Task not found");
    }

    public record TaskDetails(Long listId, String title, String notes, LocalDate dueDate, boolean important) {
    }

    public record ListResponse(long id, String name, TaskList.Kind kind) {
        private static ListResponse fromList(TaskList list) {
            return new ListResponse(list.getId(), list.getName(), list.getKind());
        }
    }

    public record TaskResponse(long id, long listId, String title, String notes, String dueDate, boolean important,
            boolean completed, boolean inMyDay, String remindAt, boolean recurring) {
        private static TaskResponse fromTask(Task task, boolean inMyDay) {
            LocalDate dueDate = task.getDueDate();
            Instant remindAt = task.getRemindAt();
            return new TaskResponse(task.getId(), task.getListId(), task.getTitle(), task.getNotes(),
                    dueDate == null ? null : dueDate.toString(), Boolean.TRUE.equals(task.getIsImportant()),
                    task.getCompletedAt() != null, inMyDay, remindAt == null ? null : remindAt.toString(),
                    task.getRecurrenceId() != null);
        }
    }
}
