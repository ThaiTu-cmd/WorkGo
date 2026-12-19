package com.workgo.order.service;

import com.workgo.order.dto.ApiResponse;
import com.workgo.order.dto.response.client.ProviderProfileResponse;
import com.workgo.order.entity.ProviderAdmission;
import com.workgo.order.enumeration.client.VerificationStatus;
import com.workgo.order.exception.AppException;
import com.workgo.order.reppository.ProviderAdmissionRepository;
import com.workgo.order.reppository.ProviderRestrictionProjectionRepository;
import com.workgo.order.reppository.client.IdentityClient;
import com.workgo.order.reppository.client.TrustClient;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ProviderAdmissionServiceTest {
    @Test
    void recoveryGrantIsConsumedAtAcceptanceAndOnlyItsOrderCanReuseIt() {
        UUID provider = UUID.randomUUID(), grant = UUID.randomUUID();
        var rows = mock(ProviderAdmissionRepository.class);
        var trust = mock(TrustClient.class);
        var identity = mock(IdentityClient.class);
        var jdbc = mock(JdbcTemplate.class);
        var admission = new ProviderAdmission(provider);
        var service = new ProviderAdmissionService(rows, mock(ProviderAdmissionInitializer.class), trust, identity, jdbc,
                mock(ProviderRestrictionProjectionRepository.class));
        when(rows.lock(provider)).thenReturn(Optional.of(admission));
        when(identity.getProviderProfile(provider)).thenReturn(ProviderProfileResponse.builder()
                .providerProfileId(provider).verificationStatus(VerificationStatus.VERIFIED).build());
        when(identity.admission(provider)).thenReturn(new IdentityClient.Admission(provider, true, true, 1, grant));
        when(trust.reputation(provider)).thenReturn(ApiResponse.<TrustClient.Score>builder()
                .code(1000).result(new TrustClient.Score(provider, 10, "WG-POLICY-1.0")).build());
        when(jdbc.queryForObject(anyString(), eq(Long.class), eq(provider))).thenReturn(0L);

        service.check(provider);
        assertNull(admission.getLastConsumedRecoveryGrantId());
        assertEquals(grant, service.reserve(provider, null));
        assertEquals(grant, admission.getLastConsumedRecoveryGrantId());
        assertThrows(AppException.class, () -> service.reserve(provider, null));
        assertEquals(grant, service.reserve(provider, grant));
    }

    @Test
    void pendingProviderRequestDoesNotConsumeCapacityBeforeAcceptance() {
        var provider = UUID.randomUUID();
        var rows = mock(ProviderAdmissionRepository.class);
        var initializer = mock(ProviderAdmissionInitializer.class);
        var trust = mock(TrustClient.class);
        var identity = mock(IdentityClient.class);
        var jdbc = mock(JdbcTemplate.class);
        var restrictions = mock(ProviderRestrictionProjectionRepository.class);
        var service = new ProviderAdmissionService(rows, initializer, trust, identity, jdbc, restrictions);

        when(rows.lock(provider)).thenReturn(Optional.of(new ProviderAdmission(provider)));
        when(identity.getProviderProfile(provider)).thenReturn(ProviderProfileResponse.builder()
                .providerProfileId(provider).verificationStatus(VerificationStatus.VERIFIED).build());
        when(identity.admission(provider)).thenReturn(new IdentityClient.Admission(provider, true, true, 1, null));
        when(trust.reputation(provider)).thenReturn(ApiResponse.<TrustClient.Score>builder()
                .code(1000).result(new TrustClient.Score(provider, 80, "WG-POLICY-1.0")).build());
        when(jdbc.queryForObject(anyString(), eq(Long.class), eq(provider))).thenAnswer(call -> {
            String sql = call.getArgument(0);
            if (sql.contains("order_status not in")) {
                // One newly placed request is pending Provider acceptance; no accepted work exists.
                return sql.contains("PENDING_PROVIDER") ? 0L : 1L;
            }
            return 0L;
        });

        assertDoesNotThrow(() -> service.reserve(provider, null));
    }
}
