package com.workgo.payment.reppository;

import com.workgo.payment.entity.FinancialRestriction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Repository
public interface FinancialRestrictionRepository extends JpaRepository<FinancialRestriction, UUID> {

    @Query("select r from FinancialRestriction r where r.identitySyncedVersion < r.version "
            + "or r.catalogSyncedVersion < r.version or r.jobSyncedVersion < r.version order by r.updatedAt asc")
    List<FinancialRestriction> findAllPendingSync();

    long countByRestrictedTrue();

    Page<FinancialRestriction> findAllByRestrictedTrue(Pageable pageable);

    //chi danh dau dung version da gui: trong luc gui ma doi tiep thi van con cho gui
    @Transactional
    @Modifying
    @Query("update FinancialRestriction r set r.identitySyncedVersion = :version, r.providerId = :providerId, "
            + "r.syncedAt = :now where r.userId = :userId and r.identitySyncedVersion < :version")
    int markIdentitySynced(UUID userId, long version, UUID providerId, Instant now);

    @Transactional
    @Modifying
    @Query("update FinancialRestriction r set r.catalogSyncedVersion = :version, r.syncedAt = :now "
            + "where r.userId = :userId and r.catalogSyncedVersion < :version")
    int markCatalogSynced(UUID userId, long version, Instant now);

    @Transactional @Modifying
    @Query("update FinancialRestriction r set r.jobSyncedVersion = :version, r.syncedAt = :now where r.userId = :userId and r.jobSyncedVersion < :version")
    int markJobSynced(UUID userId, long version, Instant now);

    @Transactional @Modifying
    @Query("update FinancialRestriction r set r.lastError = :error where r.userId = :userId and r.version = :version")
    int markError(UUID userId, long version, String error);
}
