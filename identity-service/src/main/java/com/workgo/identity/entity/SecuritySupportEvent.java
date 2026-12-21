package com.workgo.identity.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "security_support_events")
@Getter
@Setter
@NoArgsConstructor
public class SecuritySupportEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "case_id", nullable = false, updatable = false)
    private UUID caseId;

    @Column(name = "actor_id")
    private UUID actorId;

    @Column(name = "actor_label", nullable = false, length = 120)
    private String actorLabel;

    @Column(name = "action", nullable = false, length = 32)
    private String action;

    @Column(name = "visibility", nullable = false, length = 16)
    private String visibility = "INTERNAL";

    @Column(name = "message", length = 2000)
    private String message;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
}
