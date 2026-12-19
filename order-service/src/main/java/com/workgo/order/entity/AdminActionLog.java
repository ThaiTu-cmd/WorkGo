package com.workgo.order.entity;

import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.Immutable;

import java.time.Instant;
import java.util.UUID;

@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@Entity
@Immutable
@Table(name = "admin_action_logs", indexes = {
        @Index(name = "idx_admin_action_logs_target", columnList = "target_type, target_id, created_at"),
        @Index(name = "idx_admin_action_logs_actor", columnList = "actor_id, created_at")
})
public class AdminActionLog {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "admin_action_log_id")
    UUID adminActionLogId;

    @Column(name = "actor_id", nullable = false)
    UUID actorId;

    @Column(name = "actor_role", nullable = false, length = 32)
    String actorRole;

    @Column(name = "action", nullable = false, length = 64)
    String action;

    @Column(name = "target_type", nullable = false, length = 64)
    String targetType;

    @Column(name = "target_id", length = 128)
    String targetId;

    @Column(name = "reason", length = 1000)
    String reason;

    @Column(name = "before_state", columnDefinition = "TEXT")
    String beforeState;

    @Column(name = "after_state", columnDefinition = "TEXT")
    String afterState;

    @Column(name = "correlation_id", length = 128)
    String correlationId;

    @Builder.Default
    @Column(name = "source", nullable = false, length = 32, updatable = false)
    String source = "ORDER";

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    Instant createdAt = Instant.now();
}
