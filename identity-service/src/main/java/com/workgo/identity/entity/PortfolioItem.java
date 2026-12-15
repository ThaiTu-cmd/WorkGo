package com.workgo.identity.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity @Table(name = "portfolio_items") @Getter @Setter @NoArgsConstructor
public class PortfolioItem {
    @Id @GeneratedValue(strategy = GenerationType.UUID) @Column(name = "portfolio_item_id") private UUID portfolioItemId;
    @Column(name = "provider_profile_id", nullable = false) private UUID providerProfileId;
    @Column(name = "category_id") private UUID categoryId;
    @Column(nullable = false, length = 160) private String title;
    @Column(columnDefinition = "text") private String description;
    @Column(name = "cover_url") private String coverUrl;
    @Column(name = "media_urls_json", columnDefinition = "text") private String mediaUrlsJson;
    @Column(name = "project_url", length = 500) private String projectUrl;
    @Column(name = "completed_date") private LocalDate completedDate;
    @Column(nullable = false, length = 32) private String status = "PUBLISHED";
    @Column(name = "created_at", nullable = false) private Instant createdAt = Instant.now();
    @Column(name = "updated_at") private Instant updatedAt;
}
