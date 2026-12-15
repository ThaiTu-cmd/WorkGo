package com.workgo.communication.entity;
import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import java.time.Instant;
import java.util.UUID;
@Document("push_tokens") @Data @NoArgsConstructor
public class PushToken {
 @Id private String id;
 private UUID userId;
 private UUID sessionId;
 @JsonIgnore private String token;
 @JsonIgnore private String tokenHash;
 private Instant updatedAt;
 private Instant expiresAt;
}
