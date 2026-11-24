package com.yakooo.backend.task;

import static com.yakooo.backend.task.TaskInput.badRequest;
import static com.yakooo.backend.task.TaskInput.parseDate;
import static com.yakooo.backend.task.TaskInput.parseId;
import static com.yakooo.backend.task.TaskInput.requireText;
import static com.yakooo.backend.task.TaskInput.validateNotes;

import java.util.List;

import com.yakooo.backend.task.TaskApiService.ListResponse;
import com.yakooo.backend.task.TaskApiService.TaskDetails;
import com.yakooo.backend.task.TaskApiService.TaskResponse;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1")
public class TaskController {

    private final TaskApiService service;

    public TaskController(TaskApiService service) {
        this.service = service;
    }

    @GetMapping("/lists")
    public List<ListResponse> findLists() {
        return service.findLists();
    }

    @PostMapping("/lists")
    @ResponseStatus(HttpStatus.CREATED)
    public ListResponse createList(@RequestBody CreateList request) {
        return service.createList(requireText(request.name(), "name", 150));
    }

    @GetMapping("/tasks")
    public List<TaskResponse> findTasks(@RequestParam(required = false) String view,
            @RequestParam(required = false) String listId) {
        return service.findTasks(view, listId == null ? null : requireId(listId, "listId"));
    }

    @PostMapping("/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    public TaskResponse createTask(@RequestBody CreateTask request) {
        TaskDetails details = details(parseId(request.listId(), "listId"), request.title(), request.notes(), request.dueDate(),
                Boolean.TRUE.equals(request.important()));
        return service.createTask(details, Boolean.TRUE.equals(request.inMyDay()));
    }

    @PutMapping("/tasks/{id}")
    public TaskResponse editTask(@PathVariable String id, @RequestBody EditTask request) {
        Long listId = parseId(request.listId(), "listId");
        if (listId == null) {
            throw badRequest("listId is required");
        }
        TaskDetails details = details(listId, request.title(), request.notes(), request.dueDate(),
                requireBoolean(request.important(), "important"));
        return service.editTask(requireId(id, "id"), details);
    }

    @PutMapping("/tasks/{id}/due-date")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setDueDate(@PathVariable String id, @RequestBody JsonNode request) {
        JsonNode dueDate = request.get("dueDate");
        if (dueDate == null || (!dueDate.isNull() && !dueDate.isString())) {
            throw badRequest("dueDate is required and must be a yyyy-mm-dd string or null");
        }
        service.setDueDate(requireId(id, "id"), parseDate(dueDate.isNull() ? null : dueDate.stringValue(), "dueDate"));
    }

    @PutMapping("/tasks/{id}/completion")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setCompletion(@PathVariable String id, @RequestBody SetCompletion request) {
        service.setCompletion(requireId(id, "id"), requireBoolean(request.completed(), "completed"));
    }

    @PutMapping("/tasks/{id}/my-day")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setMyDay(@PathVariable String id, @RequestBody SetMyDay request) {
        service.setMyDay(requireId(id, "id"), requireBoolean(request.included(), "included"));
    }

    @PutMapping("/tasks/{id}/importance")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setImportance(@PathVariable String id, @RequestBody SetImportance request) {
        service.setImportance(requireId(id, "id"), requireBoolean(request.important(), "important"));
    }

    @DeleteMapping("/tasks/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTask(@PathVariable String id) {
        service.deleteTask(requireId(id, "id"));
    }

    private static TaskDetails details(Long listId, String title, String notes, String dueDate, boolean important) {
        validateNotes(notes);
        return new TaskDetails(listId, requireText(title, "title", 255), notes, parseDate(dueDate, "dueDate"), important);
    }

    private static boolean requireBoolean(Boolean value, String field) {
        if (value == null) {
            throw badRequest(field + " is required");
        }
        return value;
    }

    private static long requireId(String value, String field) {
        try {
            long id = Long.parseLong(value);
            if (id > 0) {
                return id;
            }
        } catch (NumberFormatException ex) {
            throw badRequest(field + " must be a positive integer");
        }
        throw badRequest(field + " must be a positive integer");
    }

    public record CreateList(String name) {
    }

    public record CreateTask(String title, String notes, String dueDate, JsonNode listId, Boolean important,
            Boolean inMyDay) {
    }

    public record EditTask(String title, String notes, String dueDate, JsonNode listId, Boolean important) {
    }

    public record SetCompletion(Boolean completed) {
    }

    public record SetMyDay(Boolean included) {
    }

    public record SetImportance(Boolean important) {
    }
}
