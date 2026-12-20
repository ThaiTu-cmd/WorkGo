package com.workgo.identity.service;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.dto.request.FinancialRestrictionRequest;
import com.workgo.identity.dto.request.RatingStatsRequest;
import com.workgo.identity.dto.response.InternalProviderProfileResponse;
import com.workgo.identity.repository.InternalProviderProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class InternalProviderProfileService {
    private final InternalProviderProfileRepository repository;

    public InternalProviderProfileResponse getProviderProfile(UUID providerId) {
        return repository.findById(providerId)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
    }

    @Transactional
    public InternalProviderProfileResponse updateRatingStats(UUID providerId, RatingStatsRequest request) {
        if (request == null || request.getRatingAvg() == null || request.getRatingCount() == null
                || request.getAggregateVersion() == null || request.getAggregateVersion() <= 0
                || !Double.isFinite(request.getRatingAvg())
                || request.getRatingAvg() < 0 || request.getRatingAvg() > 5
                || request.getRatingCount() < 0
                || (request.getRatingCount() == 0 && request.getRatingAvg() != 0)) {
            throw new AppException(ErrorCode.RATING_STATS_INVALID);
        }

        var current = repository.lockRatingSnapshot(providerId)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        if (request.getAggregateVersion() == current.version()
                && (request.getRatingAvg() != current.average() || request.getRatingCount() != current.count())) {
            throw new AppException(ErrorCode.RATING_SNAPSHOT_CONFLICT);
        }
        if (request.getAggregateVersion() > current.version()) {
            repository.updateRatingStats(providerId, request.getRatingAvg(), request.getRatingCount(), request.getAggregateVersion());
        }

        return getProviderProfile(providerId);
    }

    //payment day ban sao han che tai chinh; version cu / lap lai thi bo qua
    @Transactional
    public InternalProviderProfileResponse updateFinancialRestriction(UUID userId, FinancialRestrictionRequest request) {
        if (request == null || request.getRestricted() == null
                || request.getVersion() == null || request.getVersion() <= 0) {
            throw new AppException(ErrorCode.FINANCIAL_RESTRICTION_INVALID);
        }

        var current = repository.lockFinancialRestriction(userId)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        if (request.getVersion() == current.version()
                && getProviderProfile(current.providerId()).financiallyRestricted() != request.getRestricted())
            throw new AppException(ErrorCode.RATING_SNAPSHOT_CONFLICT);
        if (request.getVersion() > current.version()) {
            repository.updateFinancialRestriction(current.providerId(), request.getRestricted(), request.getVersion());
        }

        return getProviderProfile(current.providerId());
    }

    public record RestrictionAck(UUID providerId, UUID userId, String source, long sourceVersion, boolean blocked) {}
    @Transactional
    public RestrictionAck applyFinancialRestriction(UUID userId, FinancialRestrictionRequest request) {
        var profile = updateFinancialRestriction(userId,request);
        var state = repository.lockFinancialRestriction(userId).orElseThrow();
        return new RestrictionAck(profile.providerProfileId(),userId,"FINANCIAL",state.version(),profile.financiallyRestricted());
    }

    @Transactional
    public InternalProviderProfileResponse updateCompletedOrderCount(UUID providerId, Integer completedOrderCount) {
        if (completedOrderCount == null || completedOrderCount < 0) {
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        }
        if (repository.updateCompletedOrderCount(providerId, completedOrderCount) == 0) {
            throw new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED);
        }
        return getProviderProfile(providerId);
    }
}
