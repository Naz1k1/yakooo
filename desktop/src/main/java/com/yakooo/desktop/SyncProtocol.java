package com.yakooo.desktop;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

final class SyncProtocol {

    private SyncProtocol() {
    }

    record ListItem(long id, String name, String kind, int sortOrder) {
    }

    record TaskItem(long id, long listId, String title, String notes, boolean important, LocalDate dueDate,
                    Instant remindAt, Instant completedAt, boolean recurring, int sortOrder) {
    }

    record Day(long taskId, LocalDate day, boolean included) {
    }

    record Snapshot(String serverId, List<ListItem> lists, List<TaskItem> tasks, List<Day> myDay) {
    }

    record Mutation(String serverId, String operationId, String action, Long taskId,
                    Long listId, Map<String, Object> fields) {
    }

    record Receipt(String operationId, long resourceId) {
    }
}
