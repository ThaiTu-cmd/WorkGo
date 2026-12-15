package com.workgo.identity.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name = "provider_skills") @IdClass(ProviderSkillKey.class)
@Getter @Setter @NoArgsConstructor
public class ProviderSkill {
    @Id @Column(name = "provider_profile_id") private UUID providerProfileId;
    @Id @Column(name = "skill_id") private UUID skillId;
    @Column(nullable = false, length = 32) private String level;
    @Column(name = "created_at", nullable = false) private Instant createdAt = Instant.now();
}
