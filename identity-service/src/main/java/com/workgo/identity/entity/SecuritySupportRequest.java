package com.workgo.identity.entity;
import jakarta.persistence.*;import lombok.*;import java.util.UUID;import java.time.Instant;
@Entity @Table(name="security_support_requests") @Getter @Setter @NoArgsConstructor
public class SecuritySupportRequest {
 @Id @GeneratedValue(strategy=GenerationType.UUID)private UUID id;
 @Column(nullable=false,updatable=false,length=254)private String contact;
 @Column(nullable=false,updatable=false,length=2000)private String description;
 @Column(nullable=false,updatable=false)private Instant createdAt=Instant.now();
 @Column(nullable=false)private String status="OPEN";
 @Column(name="resolved_at")private Instant resolvedAt;
 @Column(name="resolved_by")private UUID resolvedBy;
 @Column(name="resolution_note",length=1000)private String resolutionNote;
 @Column(name="assigned_team",nullable=false,length=24)private String assignedTeam="ADMIN";
 @Column(name="received_by")private UUID receivedBy;
 @Column(name="received_at")private Instant receivedAt;
 @Column(name="escalated_at")private Instant escalatedAt;
 @Column(name="escalated_by")private UUID escalatedBy;
 @Column(name="updated_at")private Instant updatedAt;
 @Version private Long version;
}
