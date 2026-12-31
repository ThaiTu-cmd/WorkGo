package com.workgo.payment.reppository;

import com.workgo.payment.dto.gateway.TopUpQueryTarget;
import com.workgo.payment.entity.WalletTopUp;
import com.workgo.payment.enumeration.PaymentGateway;
import com.workgo.payment.enumeration.TopUpStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WalletTopUpRepository extends JpaRepository<WalletTopUp, UUID>, JpaSpecificationExecutor<WalletTopUp> {

    Optional<WalletTopUp> findByIdempotencyKey(String idempotencyKey);

    Optional<WalletTopUp> findByTopUpCode(String topUpCode);

    Optional<WalletTopUp> findByTopUpIdAndUserId(UUID topUpId, UUID userId);

    List<WalletTopUp> findAllByUserIdOrderByCreatedAtDesc(UUID userId);

    List<WalletTopUp> findAllByStatusAndExpiresAtBefore(TopUpStatus status, Instant now);

    List<WalletTopUp> findAllByStatusOrderByCreatedAtAsc(TopUpStatus status);

    long countByStatus(TopUpStatus status);

    @Query("select coalesce(sum(t.amount), 0) from WalletTopUp t where t.userId = :userId "
            + "and t.createdAt >= :from and t.currency = 'VND' and t.status <> :ignored")
    long sumAmountSince(UUID userId, Instant from, TopUpStatus ignored);

    boolean existsByTopUpIdAndUserId(UUID topUpId, UUID userId);

    //khong tang version: chi la moc chong hoi cong qua day
    @Transactional
    @Modifying
    @Query("update WalletTopUp t set t.lastQueriedAt = :now where t.topUpId = :topUpId "
            + "and t.status in :statuses and t.gateway <> :excluded "
            + "and (t.lastQueriedAt is null or t.lastQueriedAt < :queriedBefore)")
    int claimForGatewayQuery(UUID topUpId, Instant now, Instant queriedBefore,
                             Collection<TopUpStatus> statuses, PaymentGateway excluded);

    @Query("select new com.workgo.payment.dto.gateway.TopUpQueryTarget("
            + "t.topUpCode, t.gateway, t.amount, t.currency, t.createdAt, t.expiresAt) "
            + "from WalletTopUp t where t.topUpId = :topUpId")
    Optional<TopUpQueryTarget> findQueryTarget(UUID topUpId);

    @Query("select t.topUpId from WalletTopUp t where t.status in :statuses and t.gateway in :gateways "
            + "and t.createdAt between :createdFrom and :createdTo "
            + "and (t.lastQueriedAt is null or t.lastQueriedAt < :queriedBefore) "
            + "order by t.lastQueriedAt asc nulls first, t.createdAt asc")
    List<UUID> findIdsToQuery(Collection<TopUpStatus> statuses, Collection<PaymentGateway> gateways,
                              Instant createdFrom, Instant createdTo, Instant queriedBefore, Limit limit);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from WalletTopUp t where t.topUpId = :topUpId")
    Optional<WalletTopUp> findByIdForUpdate(UUID topUpId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from WalletTopUp t where t.topUpCode = :topUpCode")
    Optional<WalletTopUp> findByTopUpCodeForUpdate(String topUpCode);
}
