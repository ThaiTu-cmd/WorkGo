package com.workgo.payment.reppository;

import com.workgo.payment.entity.EscrowAccount;
import com.workgo.payment.enumeration.EscrowFundingSource;
import com.workgo.payment.enumeration.EscrowStatus;
import com.workgo.payment.enumeration.OrderSyncStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface EscrowAccountRepository extends JpaRepository<EscrowAccount, UUID>, JpaSpecificationExecutor<EscrowAccount> {

    Optional<EscrowAccount> findByOrderId(UUID orderId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from EscrowAccount e where e.orderId = :orderId")
    Optional<EscrowAccount> findByOrderIdForUpdate(UUID orderId);

    boolean existsByOrderId(UUID orderId);

    Optional<EscrowAccount> findByPayment_PaymentId(UUID paymentId);

    List<EscrowAccount> findAllByFundingSourceAndOrderSyncStatusAndOrderSyncRetryCountLessThan(
            EscrowFundingSource fundingSource, OrderSyncStatus orderSyncStatus, int maxRetry);

    List<EscrowAccount> findAllByFundingSourceAndOrderSyncStatusAndStatusOrderByCreatedAtAsc(
            EscrowFundingSource fundingSource, OrderSyncStatus orderSyncStatus, EscrowStatus status);

    long countByStatus(EscrowStatus status);

    @Query("select coalesce(sum(e.heldAmount), 0) from EscrowAccount e where e.status = :status")
    BigDecimal sumHeldAmountByStatus(@Param("status") EscrowStatus status);

    long countByFundingSourceAndOrderSyncStatusAndStatus(
            EscrowFundingSource fundingSource, OrderSyncStatus orderSyncStatus, EscrowStatus status);

}
