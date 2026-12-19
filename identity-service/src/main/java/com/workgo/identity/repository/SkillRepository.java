package com.workgo.identity.repository;

import com.workgo.identity.entity.Skill;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SkillRepository extends JpaRepository<Skill, UUID> {
    @Query(value = "select 1 from pg_advisory_xact_lock(hashtext('identity:skill-name-and-slug'))", nativeQuery = true)
    int lockNames();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Skill s where s.skillId = :id")
    Optional<Skill> lock(UUID id);

    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select s from Skill s where s.skillId in :ids order by s.skillId")
    List<Skill> lockSelections(Collection<UUID> ids);

    List<Skill> findByIsActiveTrue(Sort sort);
    boolean existsByNameIgnoreCase(String name);
    boolean existsBySlugIgnoreCase(String slug);
    boolean existsByNameIgnoreCaseAndSkillIdNot(String name, UUID skillId);
    boolean existsBySlugIgnoreCaseAndSkillIdNot(String slug, UUID skillId);
}
