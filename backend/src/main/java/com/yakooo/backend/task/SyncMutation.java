package com.yakooo.backend.task;

import static com.yakooo.backend.task.TaskInput.badRequest;
import static com.yakooo.backend.task.TaskInput.parseDate;
import static com.yakooo.backend.task.TaskInput.parseId;
import static com.yakooo.backend.task.TaskInput.requireText;
import static com.yakooo.backend.task.TaskInput.validateNotes;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;

import com.yakooo.backend.task.TaskApiService.TaskDetails;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.ObjectNode;

record SyncMutation(String serverId, String operationId, String action, Long taskId, Long listId, Long stepId,
        JsonNode fields) {

    private static final Set<String> REQUEST_FIELDS = Set.of("serverId", "operationId", "action", "taskId", "listId",
            "stepId", "fields");
    private static final Set<String> TASK_DETAILS_FIELDS = Set.of("title", "notes", "dueDate", "important");
    private static final Set<String> STATUS_FIELDS = Set.of("status", "completedAt");
    private static final Set<String> SORT_ORDER_FIELDS = Set.of("sortOrder");
    private static final Set<String> STEP_TITLE_FIELDS = Set.of("title");
    private static final Set<String> STEP_COMPLETION_FIELDS = Set.of("completed", "completedAt");
    private static final Set<String> EMPTY_FIELDS = Set.of();
    private static final Set<String> STATUSES = Set.of(TaskApiService.STATUS_TODO, TaskApiService.STATUS_DOING,
            TaskApiService.STATUS_DONE);
    private static final Instant MIN_COMPLETION = Instant.parse("1000-01-01T00:00:00Z");
    private static final Instant MAX_COMPLETION_EXCLUSIVE = Instant.parse("+10000-01-01T00:00:00Z");

    static SyncMutation parse(JsonNode request) {
        if (request == null || !request.isObject()) {
            throw badRequest("Mutation must be a JSON object");
        }
        rejectUnknownFields(request, REQUEST_FIELDS);
        JsonNode fields = request.path("fields");
        if (!fields.isObject()) {
            throw badRequest("fields must be a JSON object");
        }
        return new SyncMutation(uuid(request, "serverId"), uuid(request, "operationId"),
                stringValue(request.path("action"), "action"), parseId(request.get("taskId"), "taskId"),
                parseId(request.get("listId"), "listId"), parseId(request.get("stepId"), "stepId"), fields);
    }

    byte[] requestHash() {
        // Object key order does not change a mutation, while omitted fields and explicit nulls do.
        ObjectNode sortedFields = new ObjectNode(JsonNodeFactory.instance, new TreeMap<>());
        sortedFields.setAll(fields.asObject());
        ObjectNode payload = JsonNodeFactory.instance.objectNode()
                .put("action", action)
                .put("taskId", taskId)
                .put("listId", listId)
                .put("stepId", stepId)
                .set("fields", sortedFields);
        try {
            return MessageDigest.getInstance("SHA-256").digest(payload.toString().getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    long apply(TaskApiService tasks) {
        return switch (action) {
            case "create-list" -> {
                requireAbsent(taskId, "taskId");
                requireAbsent(listId, "listId");
                requireAbsent(stepId, "stepId");
                rejectUnknownFields(fields, Set.of("name"));
                String name = requireText(stringValue(fields.path("name"), "name"), "name", 150);
                yield tasks.createList(name).id();
            }
            case "create-task" -> {
                requireAbsent(taskId, "taskId");
                requireAbsent(stepId, "stepId");
                long targetList = requireId(listId, "listId");
                rejectUnknownFields(fields, TASK_DETAILS_FIELDS);
                TaskDetails details = new TaskDetails(targetList, title(), notes(), dueDate(), booleanField("important"));
                yield tasks.createTask(details, false).id();
            }
            case "set-status" -> {
                long id = requireId(taskId, "taskId");
                requireAbsent(listId, "listId");
                requireAbsent(stepId, "stepId");
                rejectUnknownFields(fields, STATUS_FIELDS);
                String status = statusField();
                tasks.setStatus(id, status, optionalCompletionInstant(status));
                yield id;
            }
            case "set-sort-order" -> {
                long id = requireId(taskId, "taskId");
                requireAbsent(listId, "listId");
                requireAbsent(stepId, "stepId");
                rejectUnknownFields(fields, SORT_ORDER_FIELDS);
                tasks.setSortOrder(id, sortOrderField());
                yield id;
            }
            case "create-step" -> {
                long id = requireId(taskId, "taskId");
                requireAbsent(listId, "listId");
                requireAbsent(stepId, "stepId");
                rejectUnknownFields(fields, STEP_TITLE_FIELDS);
                yield tasks.createStep(id, requireText(stringValue(fields.path("title"), "title"), "title", 255));
            }
            case "edit-step" -> {
                long id = requireId(taskId, "taskId");
                long step = requireId(stepId, "stepId");
                requireAbsent(listId, "listId");
                rejectUnknownFields(fields, STEP_TITLE_FIELDS);
                tasks.editStep(id, step, requireText(stringValue(fields.path("title"), "title"), "title", 255));
                yield id;
            }
            case "complete-step" -> {
                long id = requireId(taskId, "taskId");
                long step = requireId(stepId, "stepId");
                requireAbsent(listId, "listId");
                rejectUnknownFields(fields, STEP_COMPLETION_FIELDS);
                boolean completed = booleanField("completed");
                tasks.setStepCompletion(id, step, completed, completedAt(completed));
                yield id;
            }
            case "delete-step" -> {
                long id = requireId(taskId, "taskId");
                long step = requireId(stepId, "stepId");
                requireAbsent(listId, "listId");
                rejectUnknownFields(fields, EMPTY_FIELDS);
                tasks.deleteStep(id, step);
                yield id;
            }
            default -> applyToTask(tasks);
        };
    }

    private long applyToTask(TaskApiService tasks) {
        long id = requireId(taskId, "taskId");
        if (!"edit-task".equals(action)) {
            requireAbsent(listId, "listId");
        }
        switch (action) {
            case "edit-task" -> {
                rejectUnknownFields(fields, TASK_DETAILS_FIELDS);
                tasks.patchTask(id, this::patchDetails);
            }
            case "complete-task" -> {
                rejectUnknownFields(fields, Set.of("completed", "completedAt"));
                boolean completed = booleanField("completed");
                tasks.setCompletion(id, completed, completedAt(completed));
            }
            case "my-day" -> {
                rejectUnknownFields(fields, Set.of("day", "included"));
                LocalDate day = parseDate(stringValue(fields.path("day"), "day"), "day");
                tasks.setMyDay(id, day, booleanField("included"));
            }
            case "set-important" -> {
                rejectUnknownFields(fields, Set.of("important"));
                tasks.setImportance(id, booleanField("important"));
            }
            case "set-due-date" -> {
                rejectUnknownFields(fields, Set.of("dueDate"));
                tasks.setDueDate(id, dueDate());
            }
            case "delete-task" -> {
                rejectUnknownFields(fields, Set.of());
                tasks.deleteTask(id);
            }
            default -> throw badRequest("Unknown sync action");
        }
        return id;
    }

    private TaskDetails patchDetails(TaskDetails current) {
        return new TaskDetails(listId == null ? current.listId() : listId,
                fields.has("title") ? title() : current.title(),
                fields.has("notes") ? notes() : current.notes(),
                fields.has("dueDate") ? dueDate() : current.dueDate(),
                fields.has("important") ? booleanField("important") : current.important());
    }

    private String title() {
        return requireText(stringValue(fields.path("title"), "title"), "title", 255);
    }

    private String notes() {
        return validateNotes(nullableText("notes"));
    }

    private LocalDate dueDate() {
        return parseDate(nullableText("dueDate"), "dueDate");
    }

    private Instant completedAt(boolean completed) {
        String value = nullableText("completedAt");
        if (!completed) {
            if (value != null) {
                throw badRequest("completedAt must be null for an incomplete task");
            }
            return null;
        }
        if (value == null) {
            throw badRequest("completedAt is required for a completed task");
        }
        return parseCompletionInstant(value);
    }

    private String statusField() {
        String value = stringValue(fields.path("status"), "status");
        if (!STATUSES.contains(value)) {
            throw badRequest("status must be TODO, DOING or DONE");
        }
        return value;
    }

    private int sortOrderField() {
        JsonNode value = fields.get("sortOrder");
        if (value == null || !value.isInt()) {
            throw badRequest("sortOrder must be an integer");
        }
        int order = value.intValue();
        if (order < 0) {
            throw badRequest("sortOrder must not be negative");
        }
        return order;
    }

    private Instant optionalCompletionInstant(String status) {
        JsonNode value = fields.get("completedAt");
        if (value == null || value.isNull()) {
            if (value != null && !TaskApiService.STATUS_DONE.equals(status)) {
                throw badRequest("completedAt is only allowed with status DONE");
            }
            return null;
        }
        if (!TaskApiService.STATUS_DONE.equals(status)) {
            throw badRequest("completedAt is only allowed with status DONE");
        }
        return parseCompletionInstant(stringValue(value, "completedAt"));
    }

    private static Instant parseCompletionInstant(String value) {
        try {
            Instant instant = Instant.parse(value);
            if (instant.isBefore(MIN_COMPLETION) || !instant.isBefore(MAX_COMPLETION_EXCLUSIVE)) {
                throw badRequest("completedAt is outside the supported date range");
            }
            return instant;
        } catch (DateTimeParseException ex) {
            throw badRequest("completedAt must be a valid ISO instant");
        }
    }

    private String nullableText(String field) {
        JsonNode value = fields.get(field);
        if (value == null) {
            throw badRequest(field + " is required");
        }
        return value.isNull() ? null : stringValue(value, field);
    }

    private boolean booleanField(String field) {
        JsonNode value = fields.path(field);
        if (!value.isBoolean()) {
            throw badRequest(field + " must be a boolean");
        }
        return value.booleanValue();
    }

    private static String stringValue(JsonNode value, String field) {
        if (!value.isString()) {
            throw badRequest(field + " must be a string");
        }
        return value.stringValue();
    }

    private static String uuid(JsonNode request, String field) {
        String value = stringValue(request.path(field), field);
        String canonical;
        try {
            canonical = UUID.fromString(value).toString();
        } catch (IllegalArgumentException ex) {
            throw badRequest(field + " must be a UUID");
        }
        if (!canonical.equalsIgnoreCase(value)) {
            throw badRequest(field + " must be a UUID");
        }
        return canonical;
    }

    private static long requireId(Long id, String field) {
        if (id == null) {
            throw badRequest(field + " is required");
        }
        return id;
    }

    private static void requireAbsent(Long id, String field) {
        if (id != null) {
            throw badRequest(field + " is not allowed for this action");
        }
    }

    private static void rejectUnknownFields(JsonNode object, Set<String> allowed) {
        for (String field : object.propertyNames()) {
            if (!allowed.contains(field)) {
                throw badRequest("Unknown field " + field);
            }
        }
    }
}
