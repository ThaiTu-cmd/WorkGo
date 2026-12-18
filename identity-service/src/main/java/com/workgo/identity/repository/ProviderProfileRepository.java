package com.workgo.identity.repository;

import com.workgo.identity.entity.ProviderProfile;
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

    interface ActorProviderProjection {
        String getUserId();
        String getProviderProfileId();
        String getBusinessName();
        String getProviderType();
        String getVerificationStatus();
        Boolean getFinanciallyRestricted();
    }

    @org.springframework.data.jpa.repository.Query(value = "SELECT CAST(user_id AS VARCHAR(36)) FROM provider_profiles WHERE is_deleted = 0 AND provider_profile_id IN (:ids) AND user_id IS NOT NULL", nativeQuery = true)
    List<String> findUserIdsByProviderProfileIds(@org.springframework.data.repository.query.Param("ids") Collection<UUID> ids);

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

    @org.springframework.data.jpa.repository.Query(
            value = "SELECT p.* FROM provider_profiles p " +
                    "JOIN users u ON u.user_id = p.user_id " +
                    "WHERE p.is_deleted = 0 AND u.status = 'ACTIVE' " +
                    "AND (:status = '' OR p.verification_status = :status) " +
                    "AND (:query = '' " +
                    "OR LOWER(COALESCE(p.business_name, '')) LIKE CONCAT('%', :query, '%') " +
                    "OR LOWER(COALESCE(p.bio, '')) LIKE CONCAT('%', :query, '%') " +
                    "OR LOWER(COALESCE(u.user_name, '')) LIKE CONCAT('%', :query, '%') " +
                    "OR LOWER(COALESCE(u.email, '')) LIKE CONCAT('%', :query, '%'))",
            countQuery = "SELECT COUNT(*) FROM provider_profiles p " +
                    "JOIN users u ON u.user_id = p.user_id " +
                    "WHERE p.is_deleted = 0 AND u.status = 'ACTIVE' " +
                    "AND (:status = '' OR p.verification_status = :status) " +
                    "AND (:query = '' " +
                    "OR LOWER(COALESCE(p.business_name, '')) LIKE CONCAT('%', :query, '%') " +
                    "OR LOWER(COALESCE(p.bio, '')) LIKE CONCAT('%', :query, '%') " +
                    "OR LOWER(COALESCE(u.user_name, '')) LIKE CONCAT('%', :query, '%') " +
                    "OR LOWER(COALESCE(u.email, '')) LIKE CONCAT('%', :query, '%'))",
            nativeQuery = true
    )
    Page<ProviderProfile> filterForAdmin(@org.springframework.data.repository.query.Param("status") String status,
                                         @org.springframework.data.repository.query.Param("query") String query,
                                         Pageable pageable);

}
