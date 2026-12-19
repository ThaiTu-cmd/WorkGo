package com.workgo.identity.repository;

import com.workgo.identity.entity.ProviderSkill;
import com.workgo.identity.entity.ProviderSkillKey;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface ProviderSkillRepository extends JpaRepository<ProviderSkill, ProviderSkillKey> {
    List<ProviderSkill> findByProviderProfileId(UUID providerProfileId);
    void deleteByProviderProfileId(UUID providerProfileId);
    boolean existsBySkillId(UUID skillId);
}
