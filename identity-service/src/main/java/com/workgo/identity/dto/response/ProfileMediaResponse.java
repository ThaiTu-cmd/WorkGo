package com.workgo.identity.dto.response;

import com.workgo.identity.enumeration.ProfileMediaContext;
import java.time.Instant;
import java.util.UUID;

public record ProfileMediaResponse(UUID mediaId, ProfileMediaContext context, String url,
                                   String mimeType, String originalName, long sizeBytes,
                                   String sha256, Instant createdAt) {
}
