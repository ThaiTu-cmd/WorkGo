package com.workgo.identity.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="sanction_appeal_files") @Getter @Setter @NoArgsConstructor
public class SanctionAppealFile {
 @Id private UUID id;
 @Column(nullable=false,updatable=false) private UUID sanctionId;
 @Column(nullable=false,updatable=false) private UUID ownerId;
 @Column(nullable=false,updatable=false) private String originalName;
 @Column(nullable=false,updatable=false) private String mimeType;
 @Column(nullable=false,updatable=false) private long sizeBytes;
 @Column(nullable=false,updatable=false,length=64) private String sha256;
 @Column(nullable=false,updatable=false) private String storageKey;
 @Column(nullable=false,updatable=false) private Instant createdAt;
}
