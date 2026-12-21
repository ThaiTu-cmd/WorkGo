package com.workgo.identity.repository;

import com.workgo.identity.entity.SecuritySupportEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SecuritySupportEventRepository extends JpaRepository<SecuritySupportEvent, UUID> {
    List<SecuritySupportEvent> findByCaseIdOrderByCreatedAtAsc(UUID caseId);
}
