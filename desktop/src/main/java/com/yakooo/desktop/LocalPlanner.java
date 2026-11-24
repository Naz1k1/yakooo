package com.yakooo.desktop;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.channels.OverlappingFileLockException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.sqlite.SQLiteConfig;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

final class LocalPlanner implements AutoCloseable {

    private static final String SERVER_ID = "server_id";
    private static final String BACKEND_URL = "backend_url";
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final TypeReference<Map<String, Object>> MUTATION_FIELDS = new TypeReference<>() {};
    // Fixed fractional precision keeps UTC instants chronologically ordered as SQLite text.
    private static final DateTimeFormatter TIMESTAMP = new DateTimeFormatterBuilder().appendInstant(9).toFormatter();
    private static final String TASK_QUERY = """
            WITH calendar(day, yesterday, day_start) AS (VALUES (?, ?, ?))
            SELECT t.*, COALESCE(today.included, t.due_date = calendar.day AND
                    (t.completed_at IS NULL OR t.completed_at >= calendar.day_start), 0) AS in_my_day
            FROM tasks t
            JOIN task_lists l ON l.id = t.list_id
            CROSS JOIN calendar
            LEFT JOIN task_my_day today ON today.task_id = t.id AND today.day = calendar.day
            LEFT JOIN task_my_day previous ON previous.task_id = t.id AND previous.day = calendar.yesterday
            WHERE t.deleted = 0 AND l.deleted = 0
            """;
    private static final String TASK_ORDER = " ORDER BY t.completed_at IS NOT NULL, t.sort_order,"
            + " t.server_id IS NULL, COALESCE(t.server_id, t.id)";
    private static final String PLAN_ORDER = " ORDER BY COALESCE(t.due_date || 'T00:00:00.000000000Z', t.remind_at),"
            + " t.sort_order, t.server_id IS NULL, COALESCE(t.server_id, t.id)";
    private static final String SET_MY_DAY = """
            INSERT INTO task_my_day (task_id, day, included) VALUES (?, ?, ?)
            ON CONFLICT (task_id, day) DO UPDATE SET included = excluded.included
            """;

    private final ZoneId zone;
    private final Connection connection;
    private final FileChannel lockChannel;

    LocalPlanner(Path file, ZoneId zone) throws SQLException, IOException {
        this.zone = Objects.requireNonNull(zone);
        Path absolute = file.toAbsolutePath().normalize();
        if (absolute.getParent() == null) {
            throw new IOException("本地数据库路径须指向文件。");
        }
        Files.createDirectories(absolute.getParent());
        Path database = absolute.toFile().getCanonicalFile().toPath();
        String schema;
        try (var resource = LocalPlanner.class.getResourceAsStream("local-planner.sql")) {
            if (resource == null) {
                throw new IOException("缺少本地数据库结构文件。");
            }
            schema = new String(resource.readAllBytes(), StandardCharsets.UTF_8);
        }
        lockChannel = lockDatabase(database);
        Connection opened = null;
        try {
            SQLiteConfig config = new SQLiteConfig();
            config.enforceForeignKeys(true);
            config.setBusyTimeout(5_000);
            opened = DriverManager.getConnection("jdbc:sqlite:" + database.toUri().toASCIIString(), config.toProperties());
            connection = opened;
            transaction(() -> {
                try (var statement = connection.createStatement()) {
                    for (String sql : schema.split(";")) {
                        if (!sql.isBlank()) {
                            statement.executeUpdate(sql);
                        }
                    }
                }
                return null;
            });
        } catch (SQLException | RuntimeException | Error failure) {
            if (opened != null) {
                closeOnFailure(opened, failure);
            }
            closeOnFailure(lockChannel, failure);
            throw failure;
        }
    }

    synchronized List<PlannerApi.TaskList> lists() throws SQLException {
        try (var statement = prepare("""
                SELECT id, name, kind FROM task_lists WHERE deleted = 0
                ORDER BY kind = 'DEFAULT' DESC, sort_order, server_id IS NULL, COALESCE(server_id, id)
                """); var rows = statement.executeQuery()) {
            List<PlannerApi.TaskList> lists = new ArrayList<>();
            while (rows.next()) {
                lists.add(new PlannerApi.TaskList(rows.getLong("id"), rows.getString("name"), rows.getString("kind")));
            }
            return List.copyOf(lists);
        }
    }

    synchronized List<PlannerApi.Task> tasks(String filter) throws SQLException {
        LocalDate day = LocalDate.now(zone);
        return switch (Objects.requireNonNullElse(filter, "")) {
            case "view=my-day" -> readTasks(day, " AND in_my_day = 1" + TASK_ORDER, null);
            case "view=my-day-suggestions" -> readTasks(day, """
                    AND t.completed_at IS NULL AND today.task_id IS NULL
                    AND (t.due_date IS NULL OR t.due_date <> calendar.day)
                    AND COALESCE(previous.included, t.due_date = calendar.yesterday)
                    """ + TASK_ORDER, null);
            case "view=important" -> readTasks(day, " AND t.important = 1" + TASK_ORDER, null);
            case "view=planned" -> readTasks(day,
                    " AND t.completed_at IS NULL AND (t.due_date IS NOT NULL OR t.remind_at IS NOT NULL)" + PLAN_ORDER,
                    null);
            case "" -> readTasks(day, " AND t.list_id = ?" + TASK_ORDER, requireActiveList(null));
            default -> {
                long id = parseListFilter(filter);
                if (queryLong("SELECT id FROM task_lists WHERE id = ?", id) == null) {
                    throw new IllegalArgumentException("清单不存在。");
                }
                yield readTasks(day, " AND t.list_id = ?" + TASK_ORDER, id);
            }
        };
    }

    synchronized PlannerApi.TaskList createList(String name) throws SQLException {
        requireText(name, 150, "清单名称需要 1–150 个字符。");
        return transaction(() -> {
            long id = returningId("INSERT INTO task_lists (name, kind) VALUES (?, 'CUSTOM') RETURNING id", name);
            enqueue("create-list", null, id, Map.of("name", name));
            return new PlannerApi.TaskList(id, name, "CUSTOM");
        });
    }

    synchronized PlannerApi.Task createTask(PlannerApi.TaskDraft draft) throws SQLException {
        validateTaskText(draft.title(), draft.notes());
        validateDueDate(draft.dueDate(), false);
        return transaction(() -> {
            long listId = requireActiveList(draft.listId());
            LocalDate day = LocalDate.now(zone);
            String dueDate = dateText(draft.dueDate());
            long id = returningId("""
                    INSERT INTO tasks (list_id, title, notes, due_date, important) VALUES (?, ?, ?, ?, ?) RETURNING id
                    """, listId, draft.title(), draft.notes(), dueDate, draft.important());
            Map<String, Object> fields = new LinkedHashMap<>();
            fields.put("title", draft.title());
            fields.put("notes", draft.notes());
            fields.put("dueDate", dueDate);
            fields.put("important", draft.important());
            enqueue("create-task", id, listId, fields);
            if (draft.inMyDay()) {
                changeMyDay(id, day, true);
            }
            return requireTask(id, day);
        });
    }

    synchronized PlannerApi.Task updateTask(long id, PlannerApi.TaskEdit edit) throws SQLException {
        return updateTask(id, null, edit);
    }

    synchronized PlannerApi.Task updateTask(PlannerApi.Task before, PlannerApi.TaskEdit edit) throws SQLException {
        return updateTask(before.id(), before, edit);
    }

    private PlannerApi.Task updateTask(long id, PlannerApi.Task before, PlannerApi.TaskEdit edit) throws SQLException {
        validateTaskText(edit.title(), edit.notes());
        if (edit.listId() == null) {
            throw new IllegalArgumentException("请选择任务清单。");
        }
        return transaction(() -> {
            LocalDate day = LocalDate.now(zone);
            var current = requireTask(id, day);
            var baseline = before == null ? current : before;
            Long movedTo = edit.listId() == baseline.listId() ? null : requireActiveList(edit.listId());
            Map<String, Object> fields = new LinkedHashMap<>();
            String title = current.title();
            if (!edit.title().equals(baseline.title())) {
                title = edit.title();
                fields.put("title", title);
            }
            String notes = current.notes();
            if (!Objects.equals(edit.notes(), baseline.notes())) {
                notes = edit.notes();
                fields.put("notes", notes);
            }
            LocalDate dueDate = current.dueDate();
            if (!Objects.equals(edit.dueDate(), baseline.dueDate())) {
                dueDate = edit.dueDate();
                fields.put("dueDate", dateText(dueDate));
            }
            boolean important = current.important();
            if (edit.important() != baseline.important()) {
                important = edit.important();
                fields.put("important", important);
            }
            if (movedTo == null && fields.isEmpty()) {
                return current;
            }
            validateDueDate(dueDate, current.recurring());
            long listId = movedTo == null ? current.listId() : movedTo;
            update("UPDATE tasks SET list_id = ?, title = ?, notes = ?, due_date = ?, important = ? WHERE id = ?",
                    listId, title, notes, dateText(dueDate), important, id);
            enqueue("edit-task", id, movedTo, fields);
            return requireTask(id, day);
        });
    }

    synchronized void setCompleted(long id, boolean completed) throws SQLException {
        transaction(() -> {
            Instant now = Instant.now();
            if (requireTask(id, now.atZone(zone).toLocalDate()).completed() != completed) {
                Instant completedAt = completed ? now : null;
                writeTaskColumn(id, "completed_at", timestamp(completedAt));
                Map<String, Object> fields = new LinkedHashMap<>();
                fields.put("completed", completed);
                fields.put("completedAt", completedAt == null ? null : completedAt.toString());
                enqueue("complete-task", id, null, fields);
            }
            return null;
        });
    }

    synchronized void setImportant(long id, boolean important) throws SQLException {
        transaction(() -> {
            writeTaskColumn(id, "important", important);
            enqueue("set-important", id, null, Map.of("important", important));
            return null;
        });
    }

    synchronized void setInMyDay(long id, boolean included) throws SQLException {
        transaction(() -> {
            LocalDate day = LocalDate.now(zone);
            requireTask(id, day);
            changeMyDay(id, day, included);
            return null;
        });
    }

    synchronized void setDueDate(long id, LocalDate dueDate) throws SQLException {
        transaction(() -> {
            validateDueDate(dueDate, requireTask(id, LocalDate.now(zone)).recurring());
            String value = dateText(dueDate);
            writeTaskColumn(id, "due_date", value);
            enqueue("set-due-date", id, null, Collections.singletonMap("dueDate", value));
            return null;
        });
    }

    synchronized void deleteTask(long id) throws SQLException {
        transaction(() -> {
            writeTaskColumn(id, "deleted", 1);
            enqueue("delete-task", id, null, Map.of());
            return null;
        });
    }

    synchronized String backendUrl() throws SQLException {
        return setting(BACKEND_URL);
    }

    synchronized void setBackendUrl(String address) throws SQLException {
        if (address == null) {
            update("DELETE FROM planner_settings WHERE key = ?", BACKEND_URL);
        } else {
            writeSetting(BACKEND_URL, address);
        }
    }

    synchronized int pendingCount() throws SQLException {
        try (var statement = prepare("SELECT COUNT(*) FROM outbox"); var row = statement.executeQuery()) {
            row.next();
            return row.getInt(1);
        }
    }

    synchronized void bindServer(String serverId, long serverDefaultListId) throws SQLException {
        transaction(() -> {
            establishBinding(serverId, serverDefaultListId);
            return null;
        });
    }

    synchronized SyncProtocol.Mutation nextMutation() throws SQLException {
        String serverId = setting(SERVER_ID);
        if (serverId == null) {
            return null;
        }
        try (var statement = prepare("""
                SELECT o.*, t.server_id AS remote_task_id, l.server_id AS remote_list_id
                FROM outbox o
                LEFT JOIN tasks t ON t.id = o.task_id
                LEFT JOIN task_lists l ON l.id = o.list_id
                ORDER BY o.sequence LIMIT 1
                """); var row = statement.executeQuery()) {
            if (!row.next()) {
                return null;
            }
            String action = row.getString("action");
            Long taskId = "create-task".equals(action) ? null : mappedId(row, "task_id", "remote_task_id");
            Long listId = "create-list".equals(action) ? null : mappedId(row, "list_id", "remote_list_id");
            return new SyncProtocol.Mutation(serverId, row.getString("operation_id"), action, taskId, listId,
                    JSON.readValue(row.getString("fields"), MUTATION_FIELDS));
        }
    }

    synchronized void acknowledge(SyncProtocol.Receipt receipt) throws SQLException {
        transaction(() -> {
            if (receipt.operationId() == null || receipt.resourceId() <= 0) {
                throw new IllegalArgumentException("后端返回了无效的同步回执。");
            }
            try (var statement = prepare("SELECT action, task_id, list_id FROM outbox WHERE operation_id = ?",
                    receipt.operationId()); var row = statement.executeQuery()) {
                if (!row.next()) {
                    return null;
                }
                switch (row.getString("action")) {
                    case "create-list" -> recordMapping("task_lists", row.getLong("list_id"), receipt.resourceId());
                    case "create-task" -> recordMapping("tasks", row.getLong("task_id"), receipt.resourceId());
                    default -> { }
                }
            }
            update("DELETE FROM outbox WHERE operation_id = ?", receipt.operationId());
            return null;
        });
    }

    synchronized boolean applySnapshot(SyncProtocol.Snapshot snapshot) throws SQLException {
        return transaction(() -> {
            if (pendingCount() != 0) {
                return false;
            }
            var defaults = snapshot.lists().stream().filter(list -> "DEFAULT".equals(list.kind())).toList();
            if (defaults.size() != 1) {
                throw new IllegalStateException("后端的默认任务清单不可用。");
            }
            establishBinding(snapshot.serverId(), defaults.getFirst().id());

            Map<Long, Long> listIds = new HashMap<>();
            for (var list : snapshot.lists()) {
                long id = returningId("""
                        INSERT INTO task_lists (server_id, name, kind, sort_order) VALUES (?, ?, ?, ?)
                        ON CONFLICT (server_id) DO UPDATE SET name = excluded.name, kind = excluded.kind,
                            sort_order = excluded.sort_order, deleted = 0
                        RETURNING id
                        """, list.id(), list.name(), list.kind(), list.sortOrder());
                listIds.put(list.id(), id);
            }
            Map<Long, Long> taskIds = new HashMap<>();
            for (var task : snapshot.tasks()) {
                Long listId = listIds.get(task.listId());
                if (listId == null) {
                    throw new IllegalStateException("同步的任务缺少对应清单。");
                }
                long id = returningId("""
                        INSERT INTO tasks (server_id, list_id, title, notes, important, due_date, remind_at,
                            completed_at, recurring, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT (server_id) DO UPDATE SET list_id = excluded.list_id, title = excluded.title,
                            notes = excluded.notes, important = excluded.important, due_date = excluded.due_date,
                            remind_at = excluded.remind_at, completed_at = excluded.completed_at,
                            recurring = excluded.recurring, sort_order = excluded.sort_order, deleted = 0
                        RETURNING id
                        """, task.id(), listId, task.title(), task.notes(), task.important(), dateText(task.dueDate()),
                        timestamp(task.remindAt()), timestamp(task.completedAt()), task.recurring(), task.sortOrder());
                taskIds.put(task.id(), id);
            }
            hideAbsent("tasks", taskIds);
            hideAbsent("task_lists", listIds);
            replaceMyDay(snapshot.myDay(), taskIds);
            return true;
        });
    }

    @Override
    public synchronized void close() throws SQLException {
        try (lockChannel) {
            connection.close();
        } catch (IOException failure) {
            throw new SQLException("无法释放本地数据库锁。", failure);
        }
    }

    private static FileChannel lockDatabase(Path database) throws IOException {
        // A second desktop instance could apply a stale snapshot after the first one drains the outbox.
        Path lockFile = database.resolveSibling(database.getFileName() + ".lock");
        var channel = FileChannel.open(lockFile, StandardOpenOption.CREATE, StandardOpenOption.WRITE);
        try {
            if (channel.tryLock() != null) {
                return channel;
            }
            throw new IOException("本地数据库已在另一个窗口打开。");
        } catch (OverlappingFileLockException failure) {
            var unavailable = new IOException("本地数据库已在另一个窗口打开。", failure);
            closeOnFailure(channel, unavailable);
            throw unavailable;
        } catch (IOException | RuntimeException | Error failure) {
            closeOnFailure(channel, failure);
            throw failure;
        }
    }

    private List<PlannerApi.Task> readTasks(LocalDate day, String suffix, Long id) throws SQLException {
        try (var statement = prepare(TASK_QUERY + suffix, day.toString(), day.minusDays(1).toString(),
                timestamp(day.atStartOfDay(zone).toInstant()))) {
            if (id != null) {
                statement.setLong(4, id);
            }
            try (var rows = statement.executeQuery()) {
                List<PlannerApi.Task> tasks = new ArrayList<>();
                while (rows.next()) {
                    String dueDate = rows.getString("due_date");
                    String remindAt = rows.getString("remind_at");
                    tasks.add(new PlannerApi.Task(rows.getLong("id"), rows.getLong("list_id"), rows.getString("title"),
                            rows.getString("notes"), rows.getBoolean("important"),
                            dueDate == null ? null : LocalDate.parse(dueDate), remindAt == null ? null : Instant.parse(remindAt),
                            rows.getString("completed_at") != null, rows.getBoolean("in_my_day"), rows.getBoolean("recurring")));
                }
                return List.copyOf(tasks);
            }
        }
    }

    private PlannerApi.Task requireTask(long id, LocalDate day) throws SQLException {
        var found = readTasks(day, " AND t.id = ?", id);
        if (found.isEmpty()) {
            throw new IllegalArgumentException("任务不存在。");
        }
        return found.getFirst();
    }

    private long requireActiveList(Long id) throws SQLException {
        Long found = queryLong("""
                SELECT id FROM task_lists WHERE deleted = 0 AND (id = ? OR (? IS NULL AND kind = 'DEFAULT'))
                """, id, id);
        if (found == null) {
            throw new IllegalArgumentException("清单不存在。");
        }
        return found;
    }

    private static long parseListFilter(String filter) {
        if (!filter.startsWith("listId=")) {
            throw new IllegalArgumentException("任务视图无效。");
        }
        try {
            long id = Long.parseLong(filter.substring("listId=".length()));
            if (id > 0) {
                return id;
            }
        } catch (NumberFormatException ignored) {
        }
        throw new IllegalArgumentException("清单编号须为正整数。");
    }

    private void writeTaskColumn(long id, String column, Object value) throws SQLException {
        if (update("UPDATE tasks SET " + column + " = ? WHERE id = ? AND deleted = 0"
                + " AND EXISTS (SELECT 1 FROM task_lists WHERE id = tasks.list_id AND deleted = 0)", value, id) == 0) {
            throw new IllegalArgumentException("任务不存在。");
        }
    }

    private void changeMyDay(long id, LocalDate day, boolean included) throws SQLException {
        String date = day.toString();
        update(SET_MY_DAY, id, date, included);
        enqueue("my-day", id, null, Map.of("day", date, "included", included));
    }

    private void enqueue(String action, Long taskId, Long listId, Map<String, Object> fields) throws SQLException {
        update("INSERT INTO outbox (operation_id, action, task_id, list_id, fields) VALUES (?, ?, ?, ?, ?)",
                UUID.randomUUID().toString(), action, taskId, listId, JSON.writeValueAsString(fields));
    }

    private String setting(String key) throws SQLException {
        try (var statement = prepare("SELECT value FROM planner_settings WHERE key = ?", key);
                var row = statement.executeQuery()) {
            return row.next() ? row.getString(1) : null;
        }
    }

    private void writeSetting(String key, String value) throws SQLException {
        update("""
                INSERT INTO planner_settings (key, value) VALUES (?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value
                """, key, value);
    }

    private void establishBinding(String serverId, long serverDefaultListId) throws SQLException {
        if (serverId == null || serverId.isBlank() || serverDefaultListId <= 0) {
            throw new IllegalStateException("后端返回了无效的服务器标识或默认清单。");
        }
        String current = setting(SERVER_ID);
        if (current != null && !current.equals(serverId)) {
            throw new IllegalStateException("本地数据库已与另一台后端服务器绑定，请检查后端地址。");
        }
        Long mapped = queryLong("SELECT server_id FROM task_lists WHERE kind = 'DEFAULT'");
        if (mapped == null) {
            recordMapping("task_lists", requireActiveList(null), serverDefaultListId);
        } else if (mapped != serverDefaultListId) {
            throw new IllegalStateException("后端默认清单与本地记录不一致，请检查后端地址。");
        }
        if (current == null) {
            writeSetting(SERVER_ID, serverId);
        }
    }

    private void recordMapping(String table, long localId, long serverId) throws SQLException {
        if (update("UPDATE " + table + " SET server_id = ? WHERE id = ? AND (server_id IS NULL OR server_id = ?)",
                serverId, localId, serverId) != 1) {
            throw new IllegalStateException("同步回执与本地记录不一致。");
        }
    }

    private static Long mappedId(ResultSet row, String local, String remote) throws SQLException {
        long id = row.getLong(remote);
        if (!row.wasNull()) {
            return id;
        }
        if (row.getObject(local) != null) {
            throw new IllegalStateException("待同步操作缺少对应的服务器记录。");
        }
        return null;
    }

    private void hideAbsent(String table, Map<Long, Long> incoming) throws SQLException {
        try (var hide = prepare("UPDATE " + table + " SET deleted = 1 WHERE id = ?")) {
            try (var statement = prepare("SELECT id, server_id FROM " + table + " WHERE deleted = 0");
                    var rows = statement.executeQuery()) {
                while (rows.next()) {
                    long serverId = rows.getLong("server_id");
                    if (rows.wasNull() || !incoming.containsKey(serverId)) {
                        hide.setLong(1, rows.getLong("id"));
                        hide.addBatch();
                    }
                }
            }
            hide.executeBatch();
        }
    }

    private void replaceMyDay(List<SyncProtocol.Day> days, Map<Long, Long> taskIds) throws SQLException {
        update("DELETE FROM task_my_day");
        try (var insert = prepare("INSERT INTO task_my_day (task_id, day, included) VALUES (?, ?, ?)")) {
            for (var day : days) {
                Long id = taskIds.get(day.taskId());
                if (id == null) {
                    throw new IllegalStateException("同步的‘我的一天’记录缺少对应任务。");
                }
                insert.setLong(1, id);
                insert.setString(2, day.day().toString());
                insert.setBoolean(3, day.included());
                insert.addBatch();
            }
            insert.executeBatch();
        }
    }

    private static void validateTaskText(String title, String notes) {
        requireText(title, 255, "任务标题需要 1–255 个字符。");
        if (notes != null && notes.getBytes(StandardCharsets.UTF_8).length > 65_535) {
            throw new IllegalArgumentException("备注最多 65,535 个 UTF-8 字节。");
        }
    }

    private static void requireText(String value, int maxLength, String message) {
        if (value == null || value.isBlank() || value.codePointCount(0, value.length()) > maxLength) {
            throw new IllegalArgumentException(message);
        }
    }

    private static void validateDueDate(LocalDate dueDate, boolean recurring) {
        if (dueDate == null && recurring) {
            throw new IllegalArgumentException("重复任务须设置到期日。");
        }
        if (dueDate != null && (dueDate.getYear() < 1000 || dueDate.getYear() > 9999)) {
            throw new IllegalArgumentException("到期日年份须为 1000–9999。");
        }
    }

    private static String dateText(LocalDate date) {
        return date == null ? null : date.toString();
    }

    private static String timestamp(Instant instant) {
        return instant == null ? null : TIMESTAMP.format(instant);
    }

    private PreparedStatement prepare(String sql, Object... parameters) throws SQLException {
        var statement = connection.prepareStatement(sql);
        try {
            for (int i = 0; i < parameters.length; i++) {
                statement.setObject(i + 1, parameters[i]);
            }
            return statement;
        } catch (SQLException | RuntimeException | Error failure) {
            closeOnFailure(statement, failure);
            throw failure;
        }
    }

    private int update(String sql, Object... parameters) throws SQLException {
        try (var statement = prepare(sql, parameters)) {
            return statement.executeUpdate();
        }
    }

    private Long queryLong(String sql, Object... parameters) throws SQLException {
        try (var statement = prepare(sql, parameters); var row = statement.executeQuery()) {
            if (!row.next()) {
                return null;
            }
            long value = row.getLong(1);
            return row.wasNull() ? null : value;
        }
    }

    private long returningId(String sql, Object... parameters) throws SQLException {
        Long id = queryLong(sql, parameters);
        if (id == null) {
            throw new SQLException("本地数据库未返回记录编号。");
        }
        return id;
    }

    private <T> T transaction(SqlWork<T> work) throws SQLException {
        try (var statement = connection.createStatement()) {
            statement.executeUpdate("BEGIN IMMEDIATE");
            try {
                T result = work.run();
                statement.executeUpdate("COMMIT");
                return result;
            } catch (SQLException | RuntimeException | Error failure) {
                try {
                    statement.executeUpdate("ROLLBACK");
                } catch (SQLException rollbackFailure) {
                    failure.addSuppressed(rollbackFailure);
                    closeOnFailure(connection, failure);
                }
                throw failure;
            }
        }
    }

    private static void closeOnFailure(AutoCloseable resource, Throwable failure) {
        try {
            resource.close();
        } catch (Exception suppressed) {
            failure.addSuppressed(suppressed);
        }
    }

    @FunctionalInterface
    private interface SqlWork<T> {
        T run() throws SQLException;
    }
}
