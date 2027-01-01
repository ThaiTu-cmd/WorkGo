package com.workgo.order.reppository;

import com.workgo.order.entity.CancellationCommandReceipt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface CancellationCommandReceiptRepository extends JpaRepository<CancellationCommandReceipt, UUID> {

    Optional<CancellationCommandReceipt> findByOrderIdAndActorIdAndIdempotencyKey(
            UUID orderId, UUID actorId, String idempotencyKey);

}
