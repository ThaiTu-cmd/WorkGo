package com.workgo.job.service;

import com.workgo.job.exception.AppException;
import com.workgo.job.exception.ErrorCode;
import com.workgo.job.repository.client.IdentityClient;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class PostingProfileGuard {
    private final IdentityClient identity;
    public void assertComplete(UUID userId) {
        IdentityClient.PostingEligibility result;
        try { result = identity.postingEligibility(userId); }
        catch (RuntimeException unavailable) { throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE); }
        if (result == null || !userId.equals(result.userId())) throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        if (!result.profileComplete()) throw new AppException(ErrorCode.POSTING_PROFILE_INCOMPLETE);
    }
}
