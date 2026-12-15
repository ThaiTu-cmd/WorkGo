package com.workgo.identity.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.entity.*;
import com.workgo.identity.enumeration.ProfileMediaContext;
import com.workgo.identity.repository.*;
import com.workgo.identity.util.AttributeUtil;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProfileShowcaseService {
    private final SkillRepository skills;
    private final ProviderSkillRepository providerSkills;
    private final PortfolioItemRepository portfolio;
    private final ProviderProfileRepository providers;
    private final ProfileMediaRepository media;
    private final AttributeUtil users;
    private final ObjectMapper json;

    public ProfileShowcaseService(SkillRepository skills, ProviderSkillRepository providerSkills,
                                  PortfolioItemRepository portfolio, ProviderProfileRepository providers,
                                  ProfileMediaRepository media, AttributeUtil users, ObjectMapper json) {
        this.skills = skills; this.providerSkills = providerSkills; this.portfolio = portfolio;
        this.providers = providers; this.media = media; this.users = users; this.json = json;
    }

    public record SkillSelection(UUID skillId, String level) {}
    public record ProviderSkillView(UUID skillId, String name, String slug, String level) {}
    public record PortfolioInput(UUID categoryId, String title, String description, String coverUrl,
                                 List<String> mediaUrls, String projectUrl, LocalDate completedDate, String status) {}

    public List<Skill> listSkills() { return skills.findAll(Sort.by("name")); }

    public List<ProviderSkillView> listProviderSkills(UUID providerId) {
        requireProvider(providerId);
        return providerSkills.findByProviderProfileId(providerId).stream()
                .map(row -> {
                    Skill skill = skills.findById(row.getSkillId()).orElseThrow(() -> new AppException(ErrorCode.PROFILE_FIELD_INVALID));
                    return new ProviderSkillView(skill.getSkillId(), skill.getName(), skill.getSlug(), row.getLevel());
                }).sorted(Comparator.comparing(ProviderSkillView::name)).toList();
    }

    @Transactional
    @PreAuthorize("hasRole('PROVIDER')")
    public List<ProviderSkillView> replaceMySkills(List<SkillSelection> selected) {
        UUID providerId = owner(true).getProviderProfileId();
        if (selected == null || selected.size() > 15 || selected.stream().anyMatch(item -> item == null || item.skillId() == null
                || item.level() == null || !item.level().matches("[A-Z_]{1,32}"))
                || selected.stream().map(SkillSelection::skillId).distinct().count() != selected.size()
                || skills.findAllById(selected.stream().map(SkillSelection::skillId).toList()).size() != selected.size())
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        providerSkills.deleteByProviderProfileId(providerId);
        providerSkills.flush();
        for (SkillSelection item : selected) {
            ProviderSkill row = new ProviderSkill();
            row.setProviderProfileId(providerId); row.setSkillId(item.skillId()); row.setLevel(item.level());
            providerSkills.save(row);
        }
        providerSkills.flush();
        return listProviderSkills(providerId);
    }

    public List<PortfolioItem> listPortfolio(UUID providerId) {
        requireProvider(providerId);
        return portfolio.findByProviderProfileIdAndStatusOrderByCreatedAtDesc(providerId, "PUBLISHED");
    }

    public List<PortfolioItem> listMyPortfolio() {
        return portfolio.findByProviderProfileIdOrderByCreatedAtDesc(owner(false).getProviderProfileId());
    }

    @Transactional
    @PreAuthorize("hasRole('PROVIDER')")
    public PortfolioItem createPortfolio(PortfolioInput input) {
        ProviderProfile owner = owner(true);
        if (portfolio.countByProviderProfileId(owner.getProviderProfileId()) >= 12)
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        PortfolioItem item = new PortfolioItem();
        item.setProviderProfileId(owner.getProviderProfileId());
        apply(item, input, owner.getUser().getUserId());
        return portfolio.save(item);
    }

    @Transactional
    @PreAuthorize("hasRole('PROVIDER')")
    public PortfolioItem updatePortfolio(UUID itemId, PortfolioInput input) {
        ProviderProfile owner = owner(true);
        PortfolioItem item = portfolio.findById(itemId).orElseThrow(() -> new AppException(ErrorCode.FILE_NOT_FOUND));
        if (!owner.getProviderProfileId().equals(item.getProviderProfileId())) throw new AppException(ErrorCode.UNAUTHORIZED);
        apply(item, input, owner.getUser().getUserId());
        item.setUpdatedAt(Instant.now());
        return portfolio.save(item);
    }

    @Transactional
    @PreAuthorize("hasRole('PROVIDER')")
    public void deletePortfolio(UUID itemId) {
        ProviderProfile owner = owner(true);
        PortfolioItem item = portfolio.findById(itemId).orElseThrow(() -> new AppException(ErrorCode.FILE_NOT_FOUND));
        if (!owner.getProviderProfileId().equals(item.getProviderProfileId())) throw new AppException(ErrorCode.UNAUTHORIZED);
        portfolio.delete(item);
    }

    private void apply(PortfolioItem item, PortfolioInput input, UUID userId) {
        if (input == null || input.title() == null || input.title().isBlank() || input.title().length() > 160
                || input.description() != null && input.description().length() > 10000
                || input.projectUrl() != null && input.projectUrl().length() > 500
                || input.status() != null && !Set.of("DRAFT", "PUBLISHED").contains(input.status())
                || input.mediaUrls() != null && input.mediaUrls().size() > 8)
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        checkMedia(input.coverUrl(), userId);
        if (input.mediaUrls() != null) input.mediaUrls().forEach(url -> checkMedia(url, userId));
        item.setCategoryId(input.categoryId()); item.setTitle(input.title().strip());
        item.setDescription(input.description()); item.setCoverUrl(input.coverUrl());
        try { item.setMediaUrlsJson(json.writeValueAsString(input.mediaUrls() == null ? List.of() : input.mediaUrls())); }
        catch (Exception ex) { throw new AppException(ErrorCode.PROFILE_FIELD_INVALID); }
        item.setProjectUrl(input.projectUrl()); item.setCompletedDate(input.completedDate());
        item.setStatus(input.status() == null ? "PUBLISHED" : input.status());
    }

    private void checkMedia(String url, UUID userId) {
        if (url == null) return;
        String prefix = "/api/v1/identity/profile-media/";
        if (!url.startsWith(prefix) || !url.endsWith("/content")) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        try {
            UUID id = UUID.fromString(url.substring(prefix.length(), url.length() - "/content".length()));
            ProfileMedia row = media.findById(id).orElseThrow(() -> new AppException(ErrorCode.PROFILE_FIELD_INVALID));
            if (!userId.equals(row.getOwnerUserId()) || row.getContext() != ProfileMediaContext.PORTFOLIO_MEDIA
                    || !"READY".equals(row.getStatus())) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        } catch (IllegalArgumentException ex) { throw new AppException(ErrorCode.PROFILE_FIELD_INVALID); }
    }

    private ProviderProfile owner(boolean lock) {
        UUID userId = users.getCurrentUser().getUserId();
        return (lock ? providers.lockByUserId(userId) : providers.findByUser_UserId(userId))
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
    }

    private void requireProvider(UUID id) {
        if (!providers.existsById(id)) throw new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED);
    }
}
