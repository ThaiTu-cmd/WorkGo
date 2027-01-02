package com.workgo.communication.entity;

import jakarta.validation.constraints.NotNull;
import lombok.*;
import java.util.UUID;
import java.time.Instant;
import java.util.List;
import java.util.ArrayList;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ConversationParticipant {
    @NotNull
    private UUID userId;

    @NotNull
    private Instant joinedAt;

    private Instant lastReadAt;

    /** Tin nhan nguoi nay da xoa phia minh (nguoi kia van thay binh thuong). */
    @Builder.Default
    private List<UUID> deletedMessageIds = new ArrayList<>();

    public ConversationParticipant(UUID userId, Instant joinedAt, Instant lastReadAt) {
        this.userId = userId;
        this.joinedAt = joinedAt;
        this.lastReadAt = lastReadAt;
    }
}
