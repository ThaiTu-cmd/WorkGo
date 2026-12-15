package com.workgo.identity.service;

import com.workgo.identity.dto.response.InternalProviderProfileResponse;
import com.workgo.identity.entity.ProviderReputationSnapshot;
import com.workgo.identity.enumeration.ProviderType;
import com.workgo.identity.enumeration.VerificationStatus;
import com.workgo.identity.repository.*;
import com.workgo.identity.service.admin.AdminAuditService;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ProviderPostingAdmissionTest {
    private final UUID provider = UUID.randomUUID(), user = UUID.randomUUID();
    private final ProviderSanctionRepository sanctions = mock(ProviderSanctionRepository.class);
    private final InternalProviderProfileRepository profiles = mock(InternalProviderProfileRepository.class);
    private final ProviderReputationSnapshotRepository scores = mock(ProviderReputationSnapshotRepository.class);
    private final PostingEligibilityService personal = mock(PostingEligibilityService.class);
    private final ProviderRecoveryGrantRepository recoveries = mock(ProviderRecoveryGrantRepository.class);
    private final ProviderSanctionService service = new ProviderSanctionService(sanctions,
            mock(SanctionAppealRepository.class), profiles, mock(AdminAuditService.class),
            mock(UserRepository.class), mock(RoleRepository.class), scores, recoveries,
            mock(SanctionProjectionService.class), personal, mock(NotificationOutbox.class));

    private void fixture(boolean accepting, boolean complete, Integer score) {
        when(profiles.findById(provider)).thenReturn(Optional.of(new InternalProviderProfileResponse(provider,
                ProviderType.INDIVIDUAL, "Provider", "Experience", VerificationStatus.VERIFIED,
                0, 0, 0, accepting, Instant.now(), user, "ACTIVE", false)));
        when(personal.personal(user)).thenReturn(new PostingEligibilityService.PersonalEligibility(user, complete,
                complete ? List.of() : List.of("PHONE")));
        when(recoveries.findTopByProviderIdOrderByApprovedAtDesc(provider)).thenReturn(Optional.empty());
        if (score == null) when(scores.findById(provider)).thenReturn(Optional.empty());
        else {
            var snapshot = new ProviderReputationSnapshot(provider);
            snapshot.setScore(score); snapshot.setSourceVersion(1);
            when(scores.findById(provider)).thenReturn(Optional.of(snapshot));
        }
    }

    @Test void turningOffOrdersHasAnExplicitReasonAndDoesNotPretendProfileIsMissing() {
        fixture(false, true, 80);
        var result = service.admission(provider);
        assertFalse(result.mayReceiveNewOrders());
        assertEquals(List.of("NOT_ACCEPTING_ORDERS"), result.reasons());
    }
    @Test void completePersonalProfileAndEnabledOrdersAllowPublishing() {
        fixture(true, true, 80);
        assertTrue(service.admission(provider).mayReceiveNewOrders());
        assertTrue(service.admission(provider).reasons().isEmpty());
    }
    @Test void missingPersonalInformationBlocksEvenWithVerifiedProviderAndGoodScore() {
        fixture(true, false, 80);
        assertEquals(List.of("PROFILE_INCOMPLETE"), service.admission(provider).reasons());
    }
    @Test void pendingReputationIsDistinguishedFromLowReputation() {
        fixture(true, true, null);
        assertEquals(List.of("REPUTATION_PENDING"), service.admission(provider).reasons());
        fixture(true, true, 10);
        assertEquals(List.of("LOW_REPUTATION"), service.admission(provider).reasons());
    }
    @Test void sanctionsRemainBlockedAfterPersonalInformationIsComplete() {
        fixture(true, true, 80);
        when(sanctions.active(eq(user), anyCollection(), any())).thenReturn(1L);
        assertTrue(service.admission(provider).reasons().contains("SANCTION_ACTIVE"));
        assertFalse(service.admission(provider).mayReceiveNewOrders());
    }
}
