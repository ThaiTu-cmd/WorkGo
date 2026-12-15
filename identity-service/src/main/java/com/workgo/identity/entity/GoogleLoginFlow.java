package com.workgo.identity.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="google_login_flows") @Getter @Setter @NoArgsConstructor
public class GoogleLoginFlow {
 @Id private UUID id;
 @Column(nullable=false,length=64,unique=true) private String stateHash;
 @Column(nullable=false,length=64) private String clientChallenge;
 @Column(nullable=false,length=64) private String googleVerifier;
 @Column(nullable=false,length=64) private String nonce;
 @Column(nullable=false,length=10) private String channel;
 @Column(nullable=false,length=2) private String locale;
 @Column(nullable=false,length=20) private String status;
 @Column(nullable=false) private Instant createdAt;
 @Column(nullable=false) private Instant expiresAt;
 @Column(length=64) private String ticketHash;
 private UUID userId;
}
