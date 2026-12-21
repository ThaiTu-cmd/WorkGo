package com.workgo.identity.controller;

import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.entity.Skill;
import com.workgo.identity.service.ProfileShowcaseService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController @RequiredArgsConstructor
public class SkillController {
    private final ProfileShowcaseService showcase;
    @GetMapping("/skills")
    public ApiResponse<List<Skill>> list() {
        return ApiResponse.<List<Skill>>builder().code(ErrorCode.SUCCESS.getCode())
                .result(showcase.listSkills()).build();
    }
    @GetMapping("/admin/skills")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<List<Skill>> listAdmin(@RequestParam(defaultValue = "true") boolean includeInactive) {
        return ApiResponse.<List<Skill>>builder().code(ErrorCode.SUCCESS.getCode())
                .result(showcase.listAllSkills(includeInactive)).build();
    }
    @PostMapping("/admin/skills")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<Skill> create(@Valid @RequestBody ProfileShowcaseService.SkillUpsertRequest req) {
        return ApiResponse.<Skill>builder().code(ErrorCode.SUCCESS.getCode())
                .result(showcase.createSkill(req)).build();
    }
    @PutMapping("/admin/skills/bulk-status")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<List<ProfileShowcaseService.SkillBulkItemResult>> bulkStatus(
            @RequestBody ProfileShowcaseService.SkillBulkStatusRequest req) {
        return ApiResponse.<List<ProfileShowcaseService.SkillBulkItemResult>>builder().code(ErrorCode.SUCCESS.getCode())
                .result(showcase.bulkSetSkillStatus(req)).build();
    }
    @PutMapping("/admin/skills/{skillId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<Skill> update(@PathVariable UUID skillId,
                                     @Valid @RequestBody ProfileShowcaseService.SkillUpsertRequest req) {
        return ApiResponse.<Skill>builder().code(ErrorCode.SUCCESS.getCode())
                .result(showcase.updateSkill(skillId, req)).build();
    }
    @DeleteMapping("/admin/skills/{skillId}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<ProfileShowcaseService.SkillDeleteResult> delete(
            @PathVariable UUID skillId,
            @RequestParam(required = false) String reason) {
        return ApiResponse.<ProfileShowcaseService.SkillDeleteResult>builder().code(ErrorCode.SUCCESS.getCode())
                .result(showcase.disableOrDeleteSkill(skillId, reason)).build();
    }
}
