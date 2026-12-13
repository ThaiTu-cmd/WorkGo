package com.workgo.identity.repository;

import com.workgo.identity.entity.ProviderProfile;
import com.workgo.identity.enumeration.VerificationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;


import java.util.Optional;
import java.util.UUID;

@Repository
public interface ProviderProfileRepository extends JpaRepository<ProviderProfile, UUID> {

    Optional<ProviderProfile> findByUser_UserId(UUID userId);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select p from ProviderProfile p where p.user.userId = :userId")
    Optional<ProviderProfile> lockByUserId(@org.springframework.data.repository.query.Param("userId") UUID userId);

    boolean existsByUser_UserId(UUID userId);

    Page<ProviderProfile> findAllByVerificationStatus(VerificationStatus status, Pageable pageable);

    @org.springframework.data.jpa.repository.Query("select p from ProviderProfile p where p.verificationStatus = :status " +
            "and (lower(p.businessName) like concat('%', :query, '%') or lower(p.user.userName) like concat('%', :query, '%'))")
    Page<ProviderProfile> searchForAdmin(@org.springframework.data.repository.query.Param("status") VerificationStatus status,
                                         @org.springframework.data.repository.query.Param("query") String query, Pageable pageable);

}
