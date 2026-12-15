package com.workgo.identity.controller;

import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.entity.Skill;
import com.workgo.identity.service.ProfileShowcaseService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/skills") @RequiredArgsConstructor
public class SkillController {
    private final ProfileShowcaseService showcase;
    @GetMapping
    public ApiResponse<List<Skill>> list() {
        return ApiResponse.<List<Skill>>builder().code(ErrorCode.SUCCESS.getCode())
                .result(showcase.listSkills()).build();
    }
}
