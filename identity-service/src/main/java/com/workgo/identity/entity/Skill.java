package com.workgo.identity.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name = "skills") @Getter @Setter @NoArgsConstructor
public class Skill {
    @Id @Column(name = "skill_id") private UUID skillId;
    @Column(nullable = false, length = 80, unique = true) private String name;
    @Column(nullable = false, length = 100, unique = true) private String slug;
    @Column(length = 255) private String description;
    @Column(name = "is_active", nullable = false) private Boolean isActive = true;
    @Column(name = "created_at", nullable = false) private Instant createdAt = Instant.now();
}
