package com.workgo.order.reppository;

import com.workgo.order.entity.OrderCompletedOutbox;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.*;

public interface OrderCompletedOutboxRepository extends JpaRepository<OrderCompletedOutbox, String> {
    String CURRENT_QUOTE_UNACKED = "not exists ("
            + "select 1 from OrderAgreementVersion a, RewardCommitOutbox r "
            + "where a.orderId = e.orderId "
            + "and a.versionNo = (select max(a2.versionNo) from OrderAgreementVersion a2 where a2.orderId = e.orderId) "
            + "and a.rewardQuoteRef is not null and a.rewardQuoteRef <> '' "
            + "and r.orderId = e.orderId and r.quoteRef = a.rewardQuoteRef and r.acknowledged = false) ";

    @Query("select e.eventId from OrderCompletedOutbox e where e.status in ('PENDING','SENDING') and e.nextAttemptAt <= :now "
            + "and not exists (select 1 from Order o where o.orderId = e.orderId and o.paymentStatus in ("
            + "com.workgo.order.enumeration.PaymentStatus.PENDING, "
            + "com.workgo.order.enumeration.PaymentStatus.SUCCEEDED, "
            + "com.workgo.order.enumeration.PaymentStatus.CASH_ON_SITE)) "
            + "and " + CURRENT_QUOTE_UNACKED
            + "order by e.nextAttemptAt")
    List<String> due(@Param("now") Instant now, Pageable page);

    String RACE_FAILED_FILTER = "where e.status = 'FAILED' and e.lastError = 'Trust HTTP 400' "
            + "and exists (select 1 from Order o where o.orderId = e.orderId "
            + "and o.orderStatus = com.workgo.order.enumeration.OrderStatus.COMPLETED "
            + "and o.paymentStatus in (com.workgo.order.enumeration.PaymentStatus.RELEASED, "
            + "com.workgo.order.enumeration.PaymentStatus.CASH_SETTLED)) "
            + "and " + CURRENT_QUOTE_UNACKED;

    long countByStatusAndLastError(String status, String lastError);

    @Query("select count(e) from OrderCompletedOutbox e " + RACE_FAILED_FILTER)
    long countRaceFailedCandidates();

    @Query("select e.eventId from OrderCompletedOutbox e " + RACE_FAILED_FILTER + "order by e.completedAt, e.eventId")
    List<String> findRaceFailedCandidates(Pageable page);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update OrderCompletedOutbox e set e.status='SENT', e.lastError=null, e.claimToken=null, e.nextAttemptAt=:now "
            + "where e.eventId=:id and e.status='FAILED' and e.lastError='Trust HTTP 400'")
    int markReconciledSent(@Param("id") String id, @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update OrderCompletedOutbox e set e.status='SENDING', e.claimToken=:token, e.attempts=e.attempts+1, e.nextAttemptAt=:lease where e.eventId=:id and e.status in ('PENDING','SENDING') and e.nextAttemptAt<=:now and e.attempts<:max")
    int claim(@Param("id") String id, @Param("token") UUID token, @Param("now") Instant now,
              @Param("lease") Instant lease, @Param("max") int max);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update OrderCompletedOutbox e set e.status='FAILED', e.lastError='Retry limit exhausted after expired claim', e.claimToken=null where e.status='SENDING' and e.nextAttemptAt<=:now and e.attempts>=:max")
    int failExpired(@Param("now") Instant now, @Param("max") int max);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update OrderCompletedOutbox e set e.status=:status, e.nextAttemptAt=:next, e.lastError=:error, e.claimToken=null where e.eventId=:id and e.claimToken=:token and e.status='SENDING'")
    int finish(@Param("id") String id, @Param("token") UUID token, @Param("status") String status,
               @Param("next") Instant next, @Param("error") String error);
}
