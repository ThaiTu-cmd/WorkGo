package com.workgo.identity.repository;

import com.workgo.identity.entity.RefreshSession;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.*;

public interface RefreshSessionRepository extends JpaRepository<RefreshSession, String> {
    // Scalar lookup before taking the user lock avoids a stale managed token row.
    @Query("select s.userId from RefreshSession s where s.tokenHash=:hash")
    Optional<UUID> userIdForHash(@Param("hash") String hash);
    @Modifying
    @Query("update RefreshSession s set s.revoked=true where s.familyId=:family")
    int revokeFamily(@Param("family") UUID family);
    @Modifying
    @Query("update RefreshSession s set s.revoked=true where s.userId=:userId and s.revoked=false")
    int revokeAllForUser(@Param("userId") UUID userId);
    @Modifying
    @Query("update RefreshSession s set s.authVersion=:nextVersion " +
            "where s.userId=:userId and s.revoked=false and s.rotatedTo is null " +
            "and s.authVersion=:previousVersion and s.expiresAt>:now")
    int advanceAuthVersion(@Param("userId") UUID userId,
                           @Param("previousVersion") long previousVersion,
                           @Param("nextVersion") long nextVersion,
                           @Param("now") Instant now);
    boolean existsByFamilyIdAndUserIdAndRevokedFalseAndExpiresAtAfter(UUID family, UUID user, Instant now);
}
