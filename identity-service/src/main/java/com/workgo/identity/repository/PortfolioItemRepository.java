package com.workgo.identity.repository;

import com.workgo.identity.entity.PortfolioItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface PortfolioItemRepository extends JpaRepository<PortfolioItem, UUID> {
    List<PortfolioItem> findByProviderProfileIdOrderByCreatedAtDesc(UUID providerProfileId);
    List<PortfolioItem> findByProviderProfileIdAndStatusOrderByCreatedAtDesc(UUID providerProfileId, String status);
    long countByProviderProfileId(UUID providerProfileId);
}
