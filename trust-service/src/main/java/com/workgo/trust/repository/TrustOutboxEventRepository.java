package com.workgo.trust.repository;

import com.workgo.trust.entity.TrustOutboxEvent;
import com.workgo.trust.enumeration.OutboxStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.Instant;
import java.util.*;

public interface TrustOutboxEventRepository extends JpaRepository<TrustOutboxEvent, UUID> {
    boolean existsByAggregateIdAndEventTypeAndStatus(UUID aggregateId, String eventType, OutboxStatus status);
    Optional<TrustOutboxEvent> findByAggregateIdAndEventType(UUID aggregateId,String eventType);
    List<TrustOutboxEvent> findByStatusAndEventTypeNotAndNextAttemptAtLessThanEqualOrderByNextAttemptAtAscCreatedAtAsc(
            OutboxStatus status, String type, Instant now, Pageable limit);
    List<TrustOutboxEvent> findByStatusAndEventTypeAndNextAttemptAtLessThanEqualOrderByNextAttemptAtAscCreatedAtAsc(
            OutboxStatus status, String type, Instant now, Pageable limit);

    @org.springframework.data.jpa.repository.Query(value = """
            select distinct on (aggregate_id) * from outbox_events
             where event_type='report.moderate' and aggregate_id in (:ids)
             order by aggregate_id, created_at desc, id desc
            """, nativeQuery = true)
    List<TrustOutboxEvent> latestModeration(@org.springframework.data.repository.query.Param("ids") Collection<UUID> ids);
}
