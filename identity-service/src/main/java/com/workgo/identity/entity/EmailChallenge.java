package com.workgo.identity.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="email_challenges") @Getter @Setter @NoArgsConstructor
public class EmailChallenge {
 @Id private UUID id;
 private UUID userId;
 @Column(nullable=false,length=254) private String email;
 @Column(nullable=false,length=30) private String purpose;
 @Column(nullable=false,length=64) private String codeHash;
 @Column(nullable=false,length=200) private String encryptedCode;
 @Column(nullable=false) private Instant createdAt;
 @Column(nullable=false) private Instant expiresAt;
 @Column(nullable=false) private int attempts;
 @Column(nullable=false) private int deliveryAttempts;
 private Instant sentAt;
 private Instant consumedAt;
}
