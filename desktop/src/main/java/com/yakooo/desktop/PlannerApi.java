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

    private final String origin;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final JsonMapper json = JsonMapper.builder().disable(DateTimeFeature.WRITE_DATES_AS_TIMESTAMPS).build();

    PlannerApi(String backendUrl) {
        origin = normalizeAddress(backendUrl);
    }

    static String normalizeAddress(String backendUrl) {
        URI address = URI.create(backendUrl.strip().replaceAll("/+$", ""));
        if (!("http".equalsIgnoreCase(address.getScheme()) || "https".equalsIgnoreCase(address.getScheme()))
                || address.getHost() == null || address.getUserInfo() != null
                || address.getQuery() != null || address.getFragment() != null
                || address.getPort() == 0 || address.getPort() > 65535) {
            throw new IllegalArgumentException("请输入有效的 HTTP 或 HTTPS 后端地址。");
        }
        return address.toASCIIString();
    }

    SyncProtocol.Snapshot snapshot() throws IOException, InterruptedException {
        try {
            return json.readValue(exchange("/snapshot", null), SyncProtocol.Snapshot.class);
        } catch (RequestFailed failure) {
            if (failure.status() == 404) {
                throw new IllegalStateException("当前后端缺少同步接口，请启动新版后端。", failure);
            }
            throw failure;
        }
    }

    SyncProtocol.Receipt send(SyncProtocol.Mutation mutation) throws IOException, InterruptedException {
        return json.readValue(exchange("/mutations", mutation), SyncProtocol.Receipt.class);
    }

    private String exchange(String path, Object payload) throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(URI.create(origin + "/api/v1/sync" + path))
                .timeout(Duration.ofSeconds(10))
                .header("Accept", "application/json");
        if (payload != null) {
            request.header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)));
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
        private final int status;

        RequestFailed(int status) {
            super("HTTP " + status);
            this.status = status;
        }

        int status() {
            return status;
        }
    }
}
