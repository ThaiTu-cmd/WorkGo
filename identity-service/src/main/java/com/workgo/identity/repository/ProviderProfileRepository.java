package com.workgo.identity.repository;

import com.workgo.identity.entity.ProviderProfile;
import com.workgo.identity.dto.response.ProviderProfileResponse;
import com.workgo.identity.enumeration.VerificationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;


import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ProviderProfileRepository extends JpaRepository<ProviderProfile, UUID> {

    @org.springframework.data.jpa.repository.Query(value = """
        select cast(p.provider_profile_id as varchar(36)) from provider_profiles p join users u on u.user_id=p.user_id
        where p.is_deleted=0 and u.status='ACTIVE'
          and (:verifiedOnly=false or p.verification_status='VERIFIED')
          and (:keyword='' or translate(lower(coalesce(p.business_name,'') || ' ' || coalesce(u.last_name,'') || ' ' || coalesce(u.first_name,'') || ' ' || coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'') || ' ' || u.user_name), :marks, :letters) like :pattern escape '!')
        """, nativeQuery = true)
    java.util.List<String> searchPublicProviderIds(@org.springframework.data.repository.query.Param("keyword") String keyword,
            @org.springframework.data.repository.query.Param("pattern") String pattern,
            @org.springframework.data.repository.query.Param("marks") String marks,
            @org.springframework.data.repository.query.Param("letters") String letters,
            @org.springframework.data.repository.query.Param("verifiedOnly") boolean verifiedOnly);

    Optional<ProviderProfile> findByUser_UserId(UUID userId);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select p from ProviderProfile p where p.user.userId = :userId")
    Optional<ProviderProfile> lockByUserId(@org.springframework.data.repository.query.Param("userId") UUID userId);

    boolean existsByUser_UserId(UUID userId);

    long countByVerificationStatus(VerificationStatus status);

    @org.springframework.data.jpa.repository.Query("""
            select count(p) from ProviderProfile p join p.user u
             where u.status = com.workgo.identity.enumeration.UserStatus.ACTIVE
               and p.verificationStatus = :status
            """)
    long countActiveByVerificationStatus(@org.springframework.data.repository.query.Param("status") VerificationStatus status);

    @org.springframework.data.jpa.repository.Query(value = """
            SELECT COUNT(*) FROM (
                SELECT p.user_id FROM provider_profiles p
                  JOIN users u ON u.user_id = p.user_id
                 WHERE p.is_deleted = 0 AND u.status = 'ACTIVE' AND p.verification_status = 'PENDING'
                UNION
                SELECT p.user_id FROM provider_verification v
                  JOIN provider_profiles p ON p.provider_profile_id = v.provider_profile_id
                  JOIN users u ON u.user_id = p.user_id
                 WHERE v.is_deleted = 0 AND p.is_deleted = 0 AND u.status = 'ACTIVE' AND v.verification_status = 'PENDING'
            ) pending_users
            """, nativeQuery = true)
    long countDistinctUsersAwaitingReview();

    interface ActorProviderProjection {
        String getUserId();
        String getProviderProfileId();
        String getBusinessName();
        String getProviderType();
        String getVerificationStatus();
        Boolean getFinanciallyRestricted();
    }

    // Native projection bypasses User @SQLRestriction("status = 'ACTIVE'") so disabled owners retain provider fields.
    @org.springframework.data.jpa.repository.Query(value = """
            SELECT CAST(user_id AS VARCHAR(36)) AS userId,
                   CAST(provider_profile_id AS VARCHAR(36)) AS providerProfileId,
                   business_name AS businessName,
                   provider_type AS providerType,
                   verification_status AS verificationStatus,
                   is_financially_restricted AS financiallyRestricted
            FROM provider_profiles
            WHERE is_deleted = 0 AND user_id IN (:userIds)
            """, nativeQuery = true)
    List<ActorProviderProjection> findActorProviderSummariesByUserIds(@org.springframework.data.repository.query.Param("userIds") Collection<UUID> userIds);

    Page<ProviderProfile> findAllByVerificationStatus(VerificationStatus status, Pageable pageable);

    @org.springframework.data.jpa.repository.Query("select p from ProviderProfile p where p.verificationStatus = :status " +
            "and (lower(p.businessName) like concat('%', :query, '%') or lower(p.user.userName) like concat('%', :query, '%'))")
    Page<ProviderProfile> searchForAdmin(@org.springframework.data.repository.query.Param("status") VerificationStatus status,
                                         @org.springframework.data.repository.query.Param("query") String query, Pageable pageable);

    String ADMIN_FILTER = """
             from ProviderProfile p join p.user u
             where u.status = com.workgo.identity.enumeration.UserStatus.ACTIVE
               and (cast(:status as string) is null
                    or p.verificationStatus = :status
                    or (cast(:status as string) = 'PENDING' and exists (
                        select 1 from ProviderVerification v
                         where v.providerProfile = p and v.isDeleted = 0
                           and v.verificationStatus = com.workgo.identity.enumeration.VerificationStatus.PENDING)))
               and (:pattern = '%%' or lower(p.businessName) like :pattern escape '!'
                   or lower(p.bio) like :pattern escape '!'
                   or lower(u.userName) like :pattern escape '!'
                   or lower(u.email) like :pattern escape '!')
            """;

    @org.springframework.data.jpa.repository.Query(value = """
            select new com.workgo.identity.dto.response.ProviderProfileResponse(
                p.providerProfileId, p.providerType, p.businessName, p.bio, p.headline, p.coverUrl,
                u.avatarUrl, p.serviceArea, p.yearsOfExperience, p.languages, p.workingHours,
                p.certificationsJson, p.isFinanciallyRestricted, p.verificationStatus,
                p.ratingAvg, p.ratingCount, p.completedOrderCount, p.isAcceptingOrders, p.joinedAt, u.userId)
            """ + ADMIN_FILTER, countQuery = "select count(p) " + ADMIN_FILTER)
    Page<ProviderProfileResponse> filterForAdmin(VerificationStatus status, String pattern, Pageable pageable);

}
