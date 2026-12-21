package com.workgo.payment.reppository;

import com.workgo.payment.entity.FeePolicyVersion;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface FeePolicyVersionRepository extends JpaRepository<FeePolicyVersion, UUID> {

    // Serialize allocation across instances even before the first policy exists.
    @Query(value = "select 1 from pg_advisory_xact_lock(hashtext('payment:fee-policy-version'))", nativeQuery = true)
    int lockVersionAllocation();

    Optional<FeePolicyVersion> findTopByEffectiveFromLessThanEqualOrderByEffectiveFromDescVersionNoDesc(Instant now);

    Optional<FeePolicyVersion> findTopByActiveTrueAndEffectiveFromLessThanEqualOrderByEffectiveFromDescVersionNoDesc(Instant now);

    long countByActiveTrue();

    Optional<FeePolicyVersion> findTopByOrderByVersionNoDesc();

    Optional<FeePolicyVersion> findByVersionNo(Integer versionNo);

    List<FeePolicyVersion> findAllByOrderByVersionNoDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select f from FeePolicyVersion f order by f.versionNo desc")
    List<FeePolicyVersion> lockAllOrderByVersionNoDesc();
}
