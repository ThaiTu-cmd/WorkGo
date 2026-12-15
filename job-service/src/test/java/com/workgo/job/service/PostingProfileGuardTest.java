package com.workgo.job.service;

import com.workgo.job.exception.AppException;
import com.workgo.job.exception.ErrorCode;
import com.workgo.job.repository.client.IdentityClient;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PostingProfileGuardTest {
    private final UUID user = UUID.randomUUID();
    private final IdentityClient identity = mock(IdentityClient.class);
    private final PostingProfileGuard guard = new PostingProfileGuard(identity);
    @Test void missingProfileBlocksClientPosting() {
        when(identity.postingEligibility(user)).thenReturn(new IdentityClient.PostingEligibility(user, false, List.of("PHONE")));
        assertEquals(ErrorCode.POSTING_PROFILE_INCOMPLETE, assertThrows(AppException.class,
                () -> guard.assertComplete(user)).getErrorCode());
    }
    @Test void completeProfileAllowsClientPosting() {
        when(identity.postingEligibility(user)).thenReturn(new IdentityClient.PostingEligibility(user, true, List.of()));
        assertDoesNotThrow(() -> guard.assertComplete(user));
    }
    @Test void missingOrMismatchedReceiptDoesNotUnlockPosting() {
        assertEquals(ErrorCode.DEPENDENCY_UNAVAILABLE, assertThrows(AppException.class,
                () -> guard.assertComplete(user)).getErrorCode());
        when(identity.postingEligibility(user)).thenReturn(new IdentityClient.PostingEligibility(UUID.randomUUID(), true, List.of()));
        assertEquals(ErrorCode.DEPENDENCY_UNAVAILABLE, assertThrows(AppException.class,
                () -> guard.assertComplete(user)).getErrorCode());
    }
}
