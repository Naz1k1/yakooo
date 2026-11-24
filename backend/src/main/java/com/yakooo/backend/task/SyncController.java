package com.yakooo.backend.task;

import com.yakooo.backend.task.SyncApiService.MutationResult;
import com.yakooo.backend.task.SyncApiService.Snapshot;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1/sync")
public class SyncController {

    private final SyncApiService service;

    public SyncController(SyncApiService service) {
        this.service = service;
    }

    @GetMapping("/snapshot")
    public Snapshot snapshot() {
        return service.snapshot();
    }

    @PostMapping("/mutations")
    public MutationResult mutate(@RequestBody JsonNode request) {
        return service.mutate(SyncMutation.parse(request));
    }
}
