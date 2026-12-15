package com.workgo.identity.repository;

import com.workgo.identity.entity.Skill;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface SkillRepository extends JpaRepository<Skill, UUID> {}
