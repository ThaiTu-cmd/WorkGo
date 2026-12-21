package com.workgo.identity.repository;
import com.workgo.identity.entity.ProviderScoreReview;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
public interface ProviderScoreReviewRepository extends JpaRepository<ProviderScoreReview,UUID> {
    Optional<ProviderScoreReview> findByProviderIdAndReputationVersion(UUID provider,long version);
    List<ProviderScoreReview> findTop100ByProviderIdAndOutcomeNotOrderByReviewedAtDesc(UUID provider, String outcome);
    boolean existsByProviderIdAndOutcome(UUID provider, String outcome);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "update provider_score_reviews set outcome='RECOVERY_APPROVED' where id=?1 and outcome='RECOVERY_PENDING'", nativeQuery = true)
    int completeRecovery(UUID id);

    @Modifying
    @Query(value = "delete from provider_score_reviews where id=?1 and outcome='RECOVERY_PENDING'", nativeQuery = true)
    void cancelRecovery(UUID id);

    long countByUserIdAndOutcome(UUID userId, String outcome);
}
