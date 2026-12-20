package com.workgo.identity.repository;

import com.workgo.identity.entity.ProviderVerification;
import com.workgo.identity.enumeration.VerificationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface ProviderVerificationRepository extends JpaRepository<ProviderVerification, UUID> {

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
}
