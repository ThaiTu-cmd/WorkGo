package com.workgo.identity.repository;
import com.workgo.identity.entity.SecuritySupportRequest;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface SecuritySupportRequestRepository extends JpaRepository<SecuritySupportRequest,UUID>{
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select r from SecuritySupportRequest r where r.id=:id")
    Optional<SecuritySupportRequest> lock(UUID id);
    List<SecuritySupportRequest> findTop100ByStatusOrderByCreatedAtAsc(String status);
    List<SecuritySupportRequest> findTop100ByStatusOrderByResolvedAtDescCreatedAtDesc(String status);
    List<SecuritySupportRequest> findTop100ByOrderByCreatedAtDesc();
    List<SecuritySupportRequest> findTop100ByEscalatedAtIsNotNullOrderByEscalatedAtDescCreatedAtDesc();
    List<SecuritySupportRequest> findTop100ByAssignedTeamOrderByCreatedAtDesc(String assignedTeam);
    long countByStatus(String status);

    @Query("select r from SecuritySupportRequest r where r.escalatedAt is not null " +
            "and (:status is null or upper(r.status) = :status) " +
            "order by r.escalatedAt desc, r.createdAt desc, r.id desc")
    List<SecuritySupportRequest> findEscalatedCases(@Param("status") String status, Pageable pageable);

    @Query("select r from SecuritySupportRequest r where " +
            "(r.escalatedAt is null or r.receivedBy = :actorId or r.escalatedBy = :actorId) " +
            "and (:status is null or upper(r.status) = :status) " +
            "order by r.createdAt desc, r.id desc")
    List<SecuritySupportRequest> findAdminCases(@Param("actorId") UUID actorId, @Param("status") String status, Pageable pageable);

    @Query("select count(r) from SecuritySupportRequest r where r.escalatedAt is not null and upper(r.status) not in ('RESOLVED','REJECTED')")
    long countActiveEscalated();
}
