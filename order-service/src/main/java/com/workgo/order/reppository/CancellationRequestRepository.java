package com.workgo.order.reppository;

import com.workgo.order.entity.CancellationRequest;
import com.workgo.order.enumeration.CancellationStatus;
import com.workgo.order.enumeration.OrderStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CancellationRequestRepository extends JpaRepository<CancellationRequest, UUID> {

    boolean existsByOrder_OrderId(UUID orderId);

    Optional<CancellationRequest> findByOrder_OrderId(UUID orderId);

    @Query("SELECT o.orderId FROM CancellationRequest c JOIN c.order o WHERE c.status = :status "
            + "AND c.expiresAt <= :dueBefore AND o.orderStatus IN :orderStatuses "
            + "AND (cast(:after AS uuid) IS NULL OR o.orderId > :after) ORDER BY o.orderId")
    List<UUID> findDueOrderIds(@Param("status") CancellationStatus status,
                               @Param("orderStatuses") Collection<OrderStatus> orderStatuses,
                               @Param("dueBefore") Instant dueBefore,
                               @Param("after") UUID after,
                               Pageable pageable);

}
