package com.workgo.identity.repository;

import com.workgo.identity.entity.ProviderVerification;
import com.workgo.identity.enumeration.VerificationStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ProviderVerificationRepository extends JpaRepository<ProviderVerification, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from ProviderVerification v join fetch v.providerProfile p where v.providerVerificationId = :verificationId")
    Optional<ProviderVerification> lockById(@Param("verificationId") UUID verificationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from ProviderVerification v where v.providerProfile.providerProfileId = :providerId and v.verificationStatus = :status and v.isDeleted = 0 order by v.submittedAt desc")
    List<ProviderVerification> lockByProviderAndStatus(@Param("providerId") UUID providerId, @Param("status") VerificationStatus status);

    Page<ProviderVerification> findAllByProviderProfile_ProviderProfileIdAndIsDeleted(
            UUID providerProfileId, int isDeleted, Pageable pageable);

    Page<ProviderVerification> findAllByVerificationStatus(VerificationStatus status, Pageable pageable);

    @Query(value = "select v from ProviderVerification v join fetch v.providerProfile p join fetch p.user u "
            + "where v.isDeleted = 0 and p.isDeleted = 0 and u.status = com.workgo.identity.enumeration.UserStatus.ACTIVE "
            + "and (cast(:providerId as uuid) is null or p.providerProfileId = :providerId) "
            + "and (cast(:status as string) is null or v.verificationStatus = :status)",
            countQuery = "select count(v) from ProviderVerification v join v.providerProfile p join p.user u "
                    + "where v.isDeleted = 0 and p.isDeleted = 0 and u.status = com.workgo.identity.enumeration.UserStatus.ACTIVE "
                    + "and (cast(:providerId as uuid) is null or p.providerProfileId = :providerId) "
                    + "and (cast(:status as string) is null or v.verificationStatus = :status)")
    Page<ProviderVerification> findAdminVerifications(UUID providerId, VerificationStatus status, Pageable pageable);

    boolean existsByProviderProfile_ProviderProfileIdAndVerificationStatusAndIsDeleted(
            UUID providerProfileId, VerificationStatus status, int isDeleted);

    boolean existsByVerificationStatusAndProviderProfile_ProviderProfileIdAndIsDeleted(
            VerificationStatus status, UUID id, int isDeleted);

    long countByVerificationStatusAndIsDeleted(VerificationStatus status, int isDeleted);

    @Query("""
            select count(v) from ProviderVerification v join v.providerProfile p join p.user u
             where v.isDeleted = 0 and p.isDeleted = 0
               and u.status = com.workgo.identity.enumeration.UserStatus.ACTIVE
               and v.verificationStatus = :status
            """)
    long countActiveByVerificationStatus(@Param("status") VerificationStatus status);
}
