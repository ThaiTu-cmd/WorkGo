package com.workgo.catalog.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.catalog.exception.AppException;
import com.workgo.catalog.exception.ErrorCode;
import com.workgo.catalog.repository.*;
import com.workgo.catalog.repository.httpclient.ContextIdentityClient;
import org.junit.jupiter.api.Test;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PostingProfileGuardTest {
    private final ContextIdentityClient identity = mock(ContextIdentityClient.class);
    private final ProviderFinancialRestrictionRepository financial = mock(ProviderFinancialRestrictionRepository.class);
    private final ProviderRestrictionService guard = new ProviderRestrictionService(
            financial, mock(ProviderRestrictionProjectionRepository.class), identity);
    private final UUID provider = UUID.randomUUID(), user = UUID.randomUUID();
    private final ObjectMapper json = new ObjectMapper();

    private void profile(boolean complete) throws Exception {
        when(identity.provider(provider)).thenReturn(json.readTree("{\"providerProfileId\":\"" + provider + "\",\"userId\":\"" + user + "\"}"));
        when(identity.postingEligibility(user)).thenReturn(json.readTree("{\"userId\":\"" + user + "\",\"profileComplete\":" + complete + "}"));
    }
    @Test void cannotCreateServiceBeforePersonalInformationIsComplete() throws Exception {
        profile(false);
        assertEquals(ErrorCode.POSTING_PROFILE_INCOMPLETE, assertThrows(AppException.class,
                () -> guard.assertMayCreate(provider)).getErrorCode());
    }
    @Test void cannotCreateDraftUntilOrdersAreEnabled() throws Exception {
        profile(true);
        when(identity.admission(provider)).thenReturn(json.readTree("{\"providerId\":\"" + provider + "\",\"mayReceiveNewOrders\":false,\"reasons\":[\"NOT_ACCEPTING_ORDERS\"]}"));
        assertEquals(ErrorCode.PROVIDER_RECEIVING_RESTRICTED, assertThrows(AppException.class,
                () -> guard.assertMayCreate(provider)).getErrorCode());
    }
    @Test void mayCreateServiceAfterAllRequirementsAreComplete() throws Exception {
        profile(true);
        when(identity.admission(provider)).thenReturn(json.readTree("{\"providerId\":\"" + provider + "\",\"mayReceiveNewOrders\":true,\"reasons\":[]}"));
        assertDoesNotThrow(() -> guard.assertMayCreate(provider));
    }
    @Test void cannotCreateDraftWhileVerificationOrSanctionsBlockAdmission() throws Exception {
        profile(true);
        for (String reason : new String[]{"PROVIDER_NOT_VERIFIED", "SANCTION_ACTIVE", "LOW_REPUTATION"}) {
            when(identity.admission(provider)).thenReturn(json.readTree("{\"providerId\":\"" + provider + "\",\"mayReceiveNewOrders\":false,\"reasons\":[\"" + reason + "\"]}"));
            assertEquals(ErrorCode.PROVIDER_RECEIVING_RESTRICTED, assertThrows(AppException.class,
                    () -> guard.assertMayCreate(provider)).getErrorCode());
        }
    }
    @Test void cannotCreateDraftWhileFinanciallyRestricted() throws Exception {
        profile(true);
        when(identity.admission(provider)).thenReturn(json.readTree("{\"providerId\":\"" + provider + "\",\"mayReceiveNewOrders\":true,\"reasons\":[]}"));
        when(financial.existsByProviderIdAndRestrictedTrue(provider)).thenReturn(true);
        assertEquals(ErrorCode.PROVIDER_FINANCIALLY_RESTRICTED, assertThrows(AppException.class,
                () -> guard.assertMayCreate(provider)).getErrorCode());
    }
    @Test void unavailableIdentityDoesNotUnlockCreation() {
        when(identity.provider(provider)).thenThrow(new IllegalStateException());
        assertEquals(ErrorCode.PROVIDER_ELIGIBILITY_UNAVAILABLE, assertThrows(AppException.class,
                () -> guard.assertMayCreate(provider)).getErrorCode());
    }
    @Test void receiptForDifferentUserDoesNotUnlockCreation() throws Exception {
        profile(true);
        when(identity.postingEligibility(user)).thenReturn(json.readTree("{\"userId\":\"" + UUID.randomUUID() + "\",\"profileComplete\":true}"));
        assertEquals(ErrorCode.PROVIDER_ELIGIBILITY_UNAVAILABLE, assertThrows(AppException.class,
                () -> guard.assertMayCreate(provider)).getErrorCode());
    }
}
