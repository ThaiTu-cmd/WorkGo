package com.workgo.identity.repository;
import com.workgo.identity.entity.GoogleLoginFlow;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.*;
public interface GoogleLoginFlowRepository extends JpaRepository<GoogleLoginFlow,UUID> {
 @Modifying @Query("delete from GoogleLoginFlow f where f.expiresAt<:before") int deleteExpired(@Param("before") Instant before);
 @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select f from GoogleLoginFlow f where f.stateHash=:state") Optional<GoogleLoginFlow> lockState(@Param("state") String state);
 @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select f from GoogleLoginFlow f where f.id=:id") Optional<GoogleLoginFlow> lock(@Param("id") UUID id);
 long countByCreatedAtAfter(Instant after);
}
