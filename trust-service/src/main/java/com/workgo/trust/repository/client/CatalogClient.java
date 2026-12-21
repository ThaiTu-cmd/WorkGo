package com.workgo.trust.repository.client;

import com.workgo.trust.dto.request.client.ServiceRatingStatsRequest;
import com.workgo.trust.dto.response.client.ServiceResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@FeignClient(name="trustCatalogClient", url="${app.services.catalog}", configuration=TrustClientsConfiguration.class)
public interface CatalogClient {
    record InternalModerationRequest(boolean hidden, Long expectedVersion, UUID actorId, String reason) {}
    record InternalModerationResult(UUID serviceId, UUID providerId, boolean hidden, long moderationVersion) {}

    @PutMapping("/internal/services/{serviceId}/rating-stats")
    ServiceResponse updateRatingStats(@PathVariable("serviceId") UUID serviceId, @RequestBody ServiceRatingStatsRequest request);

    @GetMapping("/internal/services/{serviceId}/moderation")
    InternalModerationResult moderationState(@PathVariable("serviceId") UUID serviceId);

    @PutMapping("/internal/services/{serviceId}/moderation")
    InternalModerationResult moderateService(@PathVariable("serviceId") UUID serviceId, @RequestBody InternalModerationRequest request);
}
