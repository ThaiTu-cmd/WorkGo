package com.workgo.order.service;

import com.workgo.order.dto.response.client.FinancialEligibilityResponse;
import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.reppository.client.PaymentClient;
import feign.FeignException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class ProviderFinancialEligibility {
    PaymentClient paymentClient;
    ProviderAdmissionService admission;

    public void checkMayStartNewWork(UUID providerId) {
        assertFinanciallyEligible(providerId);
        admission.check(providerId);
    }

    public UUID reserveNewWork(UUID providerId, UUID existingGrant) {
        assertFinanciallyEligible(providerId);
        return admission.reserve(providerId, existingGrant);
    }

    private void assertFinanciallyEligible(UUID providerId) {

        FinancialEligibilityResponse eligibility;
        try {
            eligibility = paymentClient.getFinancialEligibility(providerId);
        } catch (FeignException e) {
            throw new AppException(ErrorCode.PAYMENT_SERVICE_UNAVAILABLE);
        }

        if (eligibility == null) {
            throw new AppException(ErrorCode.PAYMENT_SERVICE_UNAVAILABLE);
        }

        if (!eligibility.isMayStartNewWork()) {
            throw new AppException(ErrorCode.ORDER_PROVIDER_FINANCIALLY_RESTRICTED);
        }
    }
}
