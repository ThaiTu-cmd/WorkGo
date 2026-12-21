package com.workgo.identity.repository;
import com.workgo.identity.entity.SecuritySupportRequest;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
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
}
