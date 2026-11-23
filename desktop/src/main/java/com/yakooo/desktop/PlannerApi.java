package com.yakooo.desktop;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.cfg.DateTimeFeature;
import tools.jackson.databind.json.JsonMapper;

final class PlannerApi implements AutoCloseable {

    record TaskList(long id, String name, String kind) {
        boolean isDefault() {
            return "DEFAULT".equals(kind);
        }
    }

    record Task(long id, long listId, String title, String notes, boolean important,
                LocalDate dueDate, Instant remindAt, boolean completed, boolean inMyDay, boolean recurring) {
    }

    record TaskDraft(Long listId, String title, String notes, LocalDate dueDate,
                     boolean important, boolean inMyDay) {
    }

    record TaskEdit(Long listId, String title, String notes, LocalDate dueDate, boolean important) {
    }

    private final URI origin;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final JsonMapper json = JsonMapper.builder().disable(DateTimeFeature.WRITE_DATES_AS_TIMESTAMPS).build();

    PlannerApi(String backendUrl) {
        origin = URI.create(backendUrl.strip().replaceAll("/+$", ""));
        if (!("http".equalsIgnoreCase(origin.getScheme()) || "https".equalsIgnoreCase(origin.getScheme()))
                || origin.getHost() == null || origin.getUserInfo() != null
                || origin.getQuery() != null || origin.getFragment() != null) {
            throw new IllegalArgumentException("后端地址须为有效的 HTTP 或 HTTPS URL");
        }
    }

    List<TaskList> lists() throws IOException, InterruptedException {
        return json.readValue(exchange("GET", "/lists", null), new TypeReference<List<TaskList>>() {});
    }

    TaskList createList(String name) throws IOException, InterruptedException {
        return json.readValue(exchange("POST", "/lists", Map.of("name", name)), TaskList.class);
    }

    List<Task> tasks(String filter) throws IOException, InterruptedException {
        return json.readValue(exchange("GET", "/tasks?" + filter, null), new TypeReference<List<Task>>() {});
    }

    Task createTask(TaskDraft task) throws IOException, InterruptedException {
        return json.readValue(exchange("POST", "/tasks", task), Task.class);
    }

    Task updateTask(long id, TaskEdit task) throws IOException, InterruptedException {
        return json.readValue(exchange("PUT", "/tasks/" + id, task), Task.class);
    }

    void setCompleted(long id, boolean completed) throws IOException, InterruptedException {
        exchange("PUT", "/tasks/" + id + "/completion", Map.of("completed", completed));
    }

    void setImportant(long id, boolean important) throws IOException, InterruptedException {
        exchange("PUT", "/tasks/" + id + "/importance", Map.of("important", important));
    }

    void setInMyDay(long id, boolean included) throws IOException, InterruptedException {
        exchange("PUT", "/tasks/" + id + "/my-day", Map.of("included", included));
    }

    void setDueDate(long id, LocalDate dueDate) throws IOException, InterruptedException {
        exchange("PUT", "/tasks/" + id + "/due-date", Collections.singletonMap("dueDate", dueDate));
    }

    void deleteTask(long id) throws IOException, InterruptedException {
        exchange("DELETE", "/tasks/" + id, null);
    }

    String address() {
        return origin.toString();
    }

    private String exchange(String method, String path, Object payload) throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(URI.create(origin + "/api/v1" + path))
                .timeout(Duration.ofSeconds(10))
                .header("Accept", "application/json");
        if (payload == null) {
            request.method(method, HttpRequest.BodyPublishers.noBody());
        } else {
            request.header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)));
        }
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new RequestFailed(response.statusCode());
        }
        return response.body();
    }

    @Override
    public void close() {
        client.shutdownNow();
    }

    static final class RequestFailed extends IOException {
        RequestFailed(int status) {
            super(switch (status) {
                case 400 -> "请求内容无效，请检查任务或清单字段。";
                case 404 -> "任务或清单不存在，或当前后端版本缺少该接口。";
                case 409 -> "数据已变更，请刷新后重试。";
                default -> "后端请求失败（HTTP " + status + "）。";
            });
        }
    }
}
