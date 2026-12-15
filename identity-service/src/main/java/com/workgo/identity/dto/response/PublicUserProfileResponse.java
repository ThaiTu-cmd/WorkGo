package com.workgo.identity.dto.response;

import java.time.Instant;
import java.util.UUID;

public record PublicUserProfileResponse(UUID userId, String userName, String firstName, String lastName,
                                        String avatarUrl, String city, String languages, String bio, Instant createdAt) {}
