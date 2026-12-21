package com.workgo.identity.repository;
import com.workgo.identity.entity.ProviderReputationSnapshot;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface ProviderReputationSnapshotRepository extends JpaRepository<ProviderReputationSnapshot,UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select p from ProviderReputationSnapshot p where p.providerId=:id")
    java.util.Optional<ProviderReputationSnapshot> lockByProviderId(@org.springframework.data.repository.query.Param("id") UUID id);
    interface PendingScore {
        UUID getProviderId();
        UUID getUserId();
        int getScore();
        long getSourceVersion();
        java.time.Instant getLowScoreSince();
        long getUsed();
        boolean getRecovering();
    }

    String QUEUE = """
            from provider_reputation_snapshots s
            join provider_profiles p on p.provider_profile_id = s.provider_id and p.is_deleted = 0
            left join provider_score_reviews r on r.provider_id = s.provider_id and r.outcome = 'RECOVERY_PENDING'
            where r.id is not null or (s.score between 0 and 4 and not exists (
                select 1 from provider_score_reviews done
                where done.provider_id = s.provider_id and done.reputation_version = s.source_version))
            """;

    @org.springframework.data.jpa.repository.Query(value = """
            select s.provider_id as "providerId", p.user_id as "userId", coalesce(r.score, s.score) as score,
                   coalesce(r.reputation_version, s.source_version) as "sourceVersion",
                   s.low_score_since as "lowScoreSince", (r.id is not null) as recovering,
                   (select count(*) from provider_score_reviews a
                    where a.user_id = p.user_id and a.outcome = 'RECOVERY_APPROVED') as used
            """ + QUEUE + " order by (r.id is not null) desc, s.low_score_since, s.provider_id limit 100", nativeQuery = true)
    java.util.List<PendingScore> pendingScoreReviews();

    @org.springframework.data.jpa.repository.Query(value = "select count(*) " + QUEUE, nativeQuery = true)
    long countPendingScoreReviews();
}
