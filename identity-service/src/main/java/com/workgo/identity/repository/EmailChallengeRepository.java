package com.workgo.identity.repository;
import com.workgo.identity.entity.EmailChallenge;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.*;
public interface EmailChallengeRepository extends JpaRepository<EmailChallenge,UUID> {
 @Query("select c.userId from EmailChallenge c where c.id=:id") Optional<UUID> findUserId(@Param("id") UUID id);
 @Modifying @Query("delete from EmailChallenge c where c.expiresAt<:before") int deleteExpired(@Param("before") Instant before);
 @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select c from EmailChallenge c where c.id=:id") Optional<EmailChallenge> lock(@Param("id") UUID id);
 long countByEmailAndCreatedAtAfter(String email,Instant after);
 long countByCreatedAtAfter(Instant after);
 List<EmailChallenge> findTop20BySentAtIsNullAndDeliveryAttemptsLessThanAndExpiresAtAfterOrderByCreatedAtAsc(int attempts,Instant now);
}
