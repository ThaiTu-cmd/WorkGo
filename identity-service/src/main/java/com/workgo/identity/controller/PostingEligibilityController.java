package com.workgo.identity.controller;

import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.repository.InternalProviderProfileRepository;
import com.workgo.identity.service.PostingEligibilityService;
import com.workgo.identity.service.ProviderSanctionService;
import com.workgo.identity.util.AttributeUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class PostingEligibilityController {
    private final PostingEligibilityService eligibility;
    private final ProviderSanctionService sanctions;
    private final InternalProviderProfileRepository profiles;
    private final AttributeUtil attributes;

    public record Check(PostingEligibilityService.PersonalEligibility personal,
                        ProviderSanctionService.Admission provider, String firstName, String lastName,
                        String phone, boolean financiallyRestricted) {}

    @GetMapping("/users/myInfo/posting-eligibility")
    public ApiResponse<Check> mine(@RequestParam(defaultValue = "false") boolean provider) {
        var user = attributes.getCurrentUser();
        var profile = provider ? profiles.findByUserId(user.getUserId()).orElse(null) : null;
        var result = new Check(eligibility.personal(user.getUserId()),
                profile == null ? null : sanctions.admission(profile.providerProfileId()),
                user.getFirstName(), user.getLastName(), user.getPhone(),
                profile != null && profile.financiallyRestricted());
        return ApiResponse.<Check>builder().code(1000).result(result).build();
    }

    @GetMapping("/internal/users/{id}/posting-eligibility")
    public PostingEligibilityService.PersonalEligibility internal(@PathVariable UUID id) {
        return eligibility.personal(id);
    }
}
