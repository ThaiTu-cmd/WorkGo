package com.workgo.identity.repository;

import com.workgo.identity.entity.Skill;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SkillRepository extends JpaRepository<Skill, UUID> {
    List<Skill> findByIsActiveTrue(Sort sort);
    boolean existsByNameIgnoreCase(String name);
    boolean existsBySlugIgnoreCase(String slug);
    boolean existsByNameIgnoreCaseAndSkillIdNot(String name, UUID skillId);
    boolean existsBySlugIgnoreCaseAndSkillIdNot(String slug, UUID skillId);
}
