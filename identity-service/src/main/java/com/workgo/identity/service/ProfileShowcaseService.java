package com.workgo.identity.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.entity.*;
import com.workgo.identity.enumeration.AdminActionType;
import com.workgo.identity.enumeration.ProfileMediaContext;
import com.workgo.identity.repository.*;
import com.workgo.identity.service.admin.AdminAction;
import com.workgo.identity.service.admin.AdminAuditService;
import com.workgo.identity.util.AttributeUtil;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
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
    private final AdminAuditService audit;

    public ProfileShowcaseService(SkillRepository skills, ProviderSkillRepository providerSkills,
                                  PortfolioItemRepository portfolio, ProviderProfileRepository providers,
                                  ProfileMediaRepository media, AttributeUtil users, ObjectMapper json,
                                  AdminAuditService audit) {
        this.skills = skills; this.providerSkills = providerSkills; this.portfolio = portfolio;
        this.providers = providers; this.media = media; this.users = users; this.json = json;
        this.audit = audit;
    }

    public record SkillSelection(UUID skillId, String level) {}
    public record SkillUpsertRequest(@NotBlank @Size(max = 80) String name,
                                     @NotBlank @Size(max = 100) String slug,
                                     @Size(max = 255) String description,
                                     Boolean isActive,
                                     @NotBlank @Size(max = 500) String reason) {}
    public record SkillDeleteResult(UUID skillId, Boolean isActive, boolean deleted) {}
    public record SkillBulkStatusRequest(List<UUID> ids, Boolean active, String reason) {}
    public record SkillBulkItemResult(UUID id, boolean ok, Boolean isActive, String error) {}

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public List<SkillBulkItemResult> bulkSetSkillStatus(SkillBulkStatusRequest req) {
        if (req == null || req.ids() == null || req.ids().isEmpty() || req.active() == null) {
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        }
        String effectiveReason = (req.reason() == null || req.reason().isBlank())
                ? (req.active() ? "SKILL_BULK_ACTIVATED" : "SKILL_BULK_DEACTIVATED")
                : requireReason(req.reason());
        skills.lockNames();
        List<SkillBulkItemResult> results = new ArrayList<>();
        for (UUID skillId : new LinkedHashSet<>(req.ids())) {
            var opt = skills.lock(skillId);
            if (opt.isEmpty()) {
                results.add(new SkillBulkItemResult(skillId, false, null, "SKILL_NOT_EXISTED"));
                continue;
            }
            Skill skill = opt.get();
            Boolean prev = skill.getIsActive();
            skill.setIsActive(req.active());
            skills.saveAndFlush(skill);
            audit.record(AdminAction.builder()
                    .action(AdminActionType.SKILLS_BULK_UPDATED)
                    .targetType("SKILL")
                    .targetId(skillId)
                    .reason(effectiveReason)
                    .beforeState(Map.of("active", prev))
                    .afterState(Map.of("active", req.active()))
                    .build());
            results.add(new SkillBulkItemResult(skillId, true, req.active(), null));
        }
        return results;
    }
    public record ProviderSkillView(UUID skillId, String name, String slug, String level) {}
    public record PortfolioInput(UUID categoryId, String title, String description, String coverUrl,
                                 List<String> mediaUrls, String projectUrl, LocalDate completedDate, String status) {}

    public List<Skill> listSkills() { return skills.findByIsActiveTrue(Sort.by("name")); }

    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public List<Skill> listAllSkills(boolean includeInactive) {
        return includeInactive ? skills.findAll(Sort.by("name")) : skills.findByIsActiveTrue(Sort.by("name"));
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public Skill createSkill(SkillUpsertRequest req) {
        if (req == null || req.name() == null || req.name().isBlank() || req.slug() == null || req.slug().isBlank())
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        String effectiveReason = requireReason(req.reason());
        String name = req.name().strip();
        String slug = req.slug().strip().toLowerCase(Locale.ROOT);
        if (name.length() > 80 || slug.length() > 100) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        skills.lockNames();
        if (skills.existsByNameIgnoreCase(name) || skills.existsBySlugIgnoreCase(slug))
            throw new AppException(ErrorCode.SKILL_EXISTED);
        Skill skill = new Skill();
        skill.setSkillId(UUID.randomUUID());
        skill.setName(name);
        skill.setSlug(slug);
        skill.setDescription(req.description() == null ? null : req.description().strip());
        skill.setIsActive(req.isActive() == null ? Boolean.TRUE : req.isActive());
        skill.setCreatedAt(Instant.now());
        skill = skills.saveAndFlush(skill);
        audit.record(AdminAction.builder()
                .action(AdminActionType.SKILL_CREATED)
                .targetType("SKILL")
                .targetId(skill.getSkillId())
                .reason(effectiveReason)
                .afterState(Map.of("active", skill.getIsActive(), "action", "SKILL_CREATED"))
                .build());
        return skill;
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public Skill updateSkill(UUID skillId, SkillUpsertRequest req) {
        if (req == null || req.name() == null || req.name().isBlank() || req.slug() == null || req.slug().isBlank())
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        String effectiveReason = requireReason(req.reason());
        skills.lockNames();
        Skill skill = skills.lock(skillId).orElseThrow(() -> new AppException(ErrorCode.SKILL_NOT_EXISTED));
        String name = req.name().strip();
        String slug = req.slug().strip().toLowerCase(Locale.ROOT);
        if (name.length() > 80 || slug.length() > 100) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        if (skills.existsByNameIgnoreCaseAndSkillIdNot(name, skillId)
                || skills.existsBySlugIgnoreCaseAndSkillIdNot(slug, skillId))
            throw new AppException(ErrorCode.SKILL_EXISTED);
        Boolean previousActive = skill.getIsActive();
        skill.setName(name);
        skill.setSlug(slug);
        skill.setDescription(req.description() == null ? null : req.description().strip());
        if (req.isActive() != null) skill.setIsActive(req.isActive());
        skill = skills.saveAndFlush(skill);
        audit.record(AdminAction.builder()
                .action(AdminActionType.SKILL_UPDATED)
                .targetType("SKILL")
                .targetId(skill.getSkillId())
                .reason(effectiveReason)
                .beforeState(Map.of("active", previousActive))
                .afterState(Map.of("active", skill.getIsActive(), "action", "SKILL_UPDATED"))
                .build());
        return skill;
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public SkillDeleteResult disableOrDeleteSkill(UUID skillId, String reason) {
        String effectiveReason = requireReason(reason);
        Skill skill = skills.lock(skillId).orElseThrow(() -> new AppException(ErrorCode.SKILL_NOT_EXISTED));
        boolean referenced = providerSkills.existsBySkillId(skillId);
        Boolean previousActive = skill.getIsActive();
        if (referenced) {
            skill.setIsActive(false);
            skills.saveAndFlush(skill);
            audit.record(AdminAction.builder()
                    .action(AdminActionType.SKILL_DISABLED)
                    .targetType("SKILL")
                    .targetId(skillId)
                    .reason(effectiveReason)
                    .beforeState(Map.of("active", previousActive))
                    .afterState(Map.of("active", false, "deleted", false))
                    .build());
            return new SkillDeleteResult(skillId, false, false);
        }
        skills.delete(skill);
        skills.flush();
        audit.record(AdminAction.builder()
                .action(AdminActionType.SKILL_DISABLED)
                .targetType("SKILL")
                .targetId(skillId)
                .reason(effectiveReason)
                .beforeState(Map.of("active", previousActive))
                .afterState(Map.of("active", false, "deleted", true))
                .build());
        return new SkillDeleteResult(skillId, false, true);
    }

    private String requireReason(String reason) {
        if (reason == null || reason.isBlank()) throw new AppException(ErrorCode.REASON_REQUIRED);
        String stripped = reason.strip();
        if (stripped.length() > 500) throw new AppException(ErrorCode.REASON_REQUIRED);
        return stripped;
    }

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
                || selected.stream().map(SkillSelection::skillId).distinct().count() != selected.size())
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        List<Skill> foundSkills = selected.isEmpty() ? List.of()
                : skills.lockSelections(selected.stream().map(SkillSelection::skillId).toList());
        if (foundSkills.size() != selected.size()
                || foundSkills.stream().anyMatch(skill -> Boolean.FALSE.equals(skill.getIsActive())))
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
