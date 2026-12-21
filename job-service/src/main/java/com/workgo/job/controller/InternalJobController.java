package com.workgo.job.controller;

import com.workgo.job.dto.response.*;
import com.workgo.job.service.InternalJobService;
import com.workgo.job.service.JobAdminService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/internal") @RequiredArgsConstructor
@PreAuthorize("hasAuthority('INTERNAL_SERVICE')")
public class InternalJobController {
    private final InternalJobService service;
    private final JobAdminService adminService;

    public record InternalModerationRequest(boolean hidden, Long expectedVersion, UUID actorId, String reason) {}

    @GetMapping("/jobs/{id}")
    public JobDetailDto job(@PathVariable UUID id) { return service.job(id); }

    @GetMapping("/jobs/{id}/moderation")
    public JobAdminService.InternalModerationResult moderationState(@PathVariable UUID id) {
        return adminService.moderationState(id);
    }

    @PutMapping("/jobs/{id}/moderation")
    public JobAdminService.InternalModerationResult moderate(@PathVariable UUID id, @RequestBody InternalModerationRequest req) {
        return adminService.moderateInternal(id, req.hidden(), req.expectedVersion(), req.actorId(), req.reason());
    }
}
