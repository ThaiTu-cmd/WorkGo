package com.workgo.order.reppository;

import com.workgo.order.entity.OrderAgreementVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.time.Instant;

@Repository
public interface OrderAgreementVersionRepository extends JpaRepository<OrderAgreementVersion, UUID> {

    Optional<OrderAgreementVersion> findTopByOrderIdOrderByVersionNoDesc(UUID orderId);

    List<OrderAgreementVersion> findAllByOrderIdOrderByVersionNoAsc(UUID orderId);

    @Modifying
    @Query(value = "update order_agreement_versions set provider_confirmed_at = :confirmedAt "
            + "where order_id = :orderId and version_no = 1 and provider_confirmed_at is null", nativeQuery = true)
    void confirmInitialVersion(UUID orderId, Instant confirmedAt);
}
