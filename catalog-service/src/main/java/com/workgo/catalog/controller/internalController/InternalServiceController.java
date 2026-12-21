package com.workgo.catalog.controller.internalController;

import com.workgo.catalog.dto.ApiResponse;
import com.workgo.catalog.dto.PageResponse;
import com.workgo.catalog.dto.request.ServiceCreationRequest;
import com.workgo.catalog.dto.request.ServiceRatingStatsRequest;
import com.workgo.catalog.dto.request.ServiceUpdateRequest;
import com.workgo.catalog.dto.response.ServiceCreationResponse;
import com.workgo.catalog.dto.response.ServiceResponse;
import com.workgo.catalog.exception.ErrorCode;
import com.workgo.catalog.service.CatalogExtrasService;
import com.workgo.catalog.service.ServiceService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@RequestMapping("/internal/services")
public class InternalServiceController {

    ServiceService serviceService;
    CatalogExtrasService catalogExtrasService;

    public record InternalModerationRequest(boolean hidden, Long expectedVersion, UUID actorId, String reason) {}

    @GetMapping("/{serviceId}")
    ServiceResponse getService(
            @PathVariable UUID serviceId
    ) {
        return serviceService.getService(serviceId);
    }

    @PutMapping("/{serviceId}/rating-stats")
    ServiceResponse updateRatingStats(
            @PathVariable UUID serviceId,
            @RequestBody ServiceRatingStatsRequest request
    ) {
        return serviceService.updateRatingStats(serviceId, request);
    }

    @GetMapping("/{serviceId}/moderation")
    @PreAuthorize("hasAuthority('INTERNAL_SERVICE')")
    CatalogExtrasService.InternalModerationResult moderationState(@PathVariable UUID serviceId) {
        return catalogExtrasService.moderationState(serviceId);
    }

    @PutMapping("/{serviceId}/moderation")
    @PreAuthorize("hasAuthority('INTERNAL_SERVICE')")
    CatalogExtrasService.InternalModerationResult moderateService(
            @PathVariable UUID serviceId,
            @RequestBody InternalModerationRequest request
    ) {
        return catalogExtrasService.moderateInternal(
                serviceId, request.hidden(), request.expectedVersion(), request.actorId(), request.reason());
    }

}
