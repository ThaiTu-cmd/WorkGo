package com.workgo.identity.dto.response;

import java.util.List;
import java.util.UUID;

public record AdminActorSummaryResponse(
        UUID userId,
        UUID providerProfileId,
        String displayName,
        String userName,
        String userStatus,
        List<String> roles,
        String businessName,
        String providerType,
        String verificationStatus,
        Boolean isFinanciallyRestricted
) {
}
