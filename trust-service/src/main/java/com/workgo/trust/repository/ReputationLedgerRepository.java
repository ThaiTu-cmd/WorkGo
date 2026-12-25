package com.workgo.trust.repository;
import com.workgo.trust.entity.ReputationLedgerEntry;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.domain.*;
import java.util.*;
public interface ReputationLedgerRepository extends JpaRepository<ReputationLedgerEntry,UUID>{
    Optional<ReputationLedgerEntry> findByProviderIdAndSourceKey(UUID provider,String source);
    List<ReputationLedgerEntry> findByDecisionIdAndKind(UUID decision,String kind);
    @Query("select coalesce(sum(e.requestedDelta),0) from ReputationLedgerEntry e where e.providerId=:provider and e.orderId=:order and e.kind in ('PENALTY','CORRECTION')")
    long penalties(UUID provider,UUID order);
    Page<ReputationLedgerEntry> findByProviderId(UUID provider,Pageable pageable);
    long countByProviderIdAndKind(UUID provider,String kind);
    @Query("select coalesce(sum(e.requestedDelta),0) from ReputationLedgerEntry e where e.providerId=:provider and e.kind='REWARD' and e.clientId=:client and e.createdAt>=:since")
    long rewardsForPair(UUID provider, UUID client, java.time.Instant since);

    @Query("select coalesce(sum(e.requestedDelta),0) from ReputationLedgerEntry e where e.providerId=:provider and e.kind='REWARD' and e.createdAt>=:since")
    long rewardsForProvider(UUID provider, java.time.Instant since);

    default long rewards(UUID provider, UUID client, java.time.Instant since) {
        return client == null ? rewardsForProvider(provider, since) : rewardsForPair(provider, client, since);
    }
}
