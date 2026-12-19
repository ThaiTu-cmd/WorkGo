package com.workgo.payment.reppository;

import com.workgo.payment.entity.FeeAssessment;
import com.workgo.payment.enumeration.FeeAssessmentStatus;
import com.workgo.payment.enumeration.FeeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface FeeAssessmentRepository extends JpaRepository<FeeAssessment, UUID> {

    Optional<FeeAssessment> findByOrderId(UUID orderId);

    boolean existsByOrderId(UUID orderId);

    List<FeeAssessment> findAllByChargedUserIdOrderByCreatedAtDesc(UUID chargedUserId);

    List<FeeAssessment> findAllByStatusOrderByCreatedAtAsc(FeeAssessmentStatus status);

    List<FeeAssessment> findAllByChargedUserIdAndFeeTypeAndStatusOrderByCreatedAtAsc(
            UUID chargedUserId, FeeType feeType, FeeAssessmentStatus status);

    long countByStatus(FeeAssessmentStatus status);

    @Query("select coalesce(sum(f.amount - f.collectedAmount), 0) from FeeAssessment f where f.status = :status")
    long sumOutstandingAmountByStatus(@Param("status") FeeAssessmentStatus status);

    @Query("select f.chargedUserId, coalesce(sum(f.amount - f.collectedAmount), 0) "
            + "from FeeAssessment f "
            + "where f.chargedUserId in :userIds and f.status = :status "
            + "group by f.chargedUserId")
    List<Object[]> sumOutstandingByUserIdsAndStatus(@Param("userIds") Collection<UUID> userIds,
                                                    @Param("status") FeeAssessmentStatus status);

    @Query("select coalesce(sum(f.collectedAmount), 0) from FeeAssessment f")
    long sumCollectedAmount();
}
