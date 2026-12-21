package com.workgo.trust.repository.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.UUID;

@FeignClient(name = "trustJobClient", url = "${app.services.job}", configuration = TrustClientsConfiguration.class)
public interface JobClient {
    record InternalModerationRequest(boolean hidden, Long expectedVersion, UUID actorId, String reason) {}
    record InternalModerationResult(UUID jobId, UUID clientId, boolean hidden, long version) {}

    @GetMapping("/internal/jobs/{id}/moderation")
    InternalModerationResult moderationState(@PathVariable("id") UUID id);

    @PutMapping("/internal/jobs/{id}/moderation")
    InternalModerationResult moderateJob(@PathVariable("id") UUID id, @RequestBody InternalModerationRequest request);
}
