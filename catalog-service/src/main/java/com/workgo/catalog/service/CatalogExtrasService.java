package com.workgo.catalog.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.catalog.dto.PageResponse;
import com.workgo.catalog.dto.response.*;
import com.workgo.catalog.entity.Service;
import com.workgo.catalog.enumeration.*;
import com.workgo.catalog.exception.*;
import com.workgo.catalog.mapper.*;
import com.workgo.catalog.repository.*;
import com.workgo.catalog.service.admin.*;
import com.workgo.catalog.utils.TokenUtils;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.*;

@Component @RequiredArgsConstructor
public class CatalogExtrasService {
    private final ServiceRepository services;
    private final BookingSlotRepository slots;
    private final ServiceMapper mapper;
    private final BookingSlotMapper slotMapper;
    private final TokenUtils tokens;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final AdminAuditService audit;
    private final EntityManager em;
    public record Faq(String question,String answer) {}
    private Service load(UUID id){return services.findById(id).orElseThrow(()->new AppException(ErrorCode.SERVICE_NOT_EXISTED));}

    @Transactional(readOnly=true)
    public ServiceResponse visible(UUID id){
        var service=load(id);
        if(service.isModerationHidden()){
            var auth=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            boolean admin=auth!=null && auth.getAuthorities().stream().anyMatch(a->Set.of("ROLE_ADMIN","ROLE_SUPER_ADMIN").contains(a.getAuthority()));
            if(!admin && (auth==null || !(auth.getPrincipal() instanceof org.springframework.security.oauth2.jwt.Jwt jwt)
                || !service.getProviderId().toString().equals(jwt.getClaimAsString("providerId")))) throw new AppException(ErrorCode.SERVICE_NOT_EXISTED);
        }
        return mapper.toServiceResponse(service);
    }
    @Transactional(readOnly=true)
    public List<Faq> faqs(UUID id){visible(id);try{return json.readValue(load(id).getFaqJson(),new TypeReference<List<Faq>>(){});}catch(Exception e){throw new AppException(ErrorCode.INVALID_KEY);}}
    @Transactional @PreAuthorize("hasRole('PROVIDER')")
    public List<Faq> saveFaqs(UUID id,List<Faq> rows){
        var service=services.findByIdForRatingUpdate(id).orElseThrow(()->new AppException(ErrorCode.SERVICE_NOT_EXISTED));tokens.assertServiceOwner(service);
        if(rows==null || rows.size()>20 || rows.stream().anyMatch(row->row==null || row.question()==null || row.answer()==null
            || row.question().isBlank() || row.question().length()>255 || row.answer().isBlank() || row.answer().length()>5000)) throw new AppException(ErrorCode.INVALID_KEY);
        try{service.setFaqJson(json.writeValueAsString(rows));}catch(Exception e){throw new AppException(ErrorCode.INVALID_KEY);}
        services.save(service);return rows;
    }
    @Transactional @PreAuthorize("isAuthenticated()")
    public boolean save(UUID id,boolean saved){
        var user=tokens.getCurrentUserId();visible(id);
        if(saved)jdbc.update("insert into saved_services(user_id,service_id,created_at) values (?,?,?) on conflict do nothing",user,id,Instant.now().atOffset(java.time.ZoneOffset.UTC));
        else jdbc.update("delete from saved_services where user_id=? and service_id=?",user,id);
        return saved;
    }
    @PreAuthorize("isAuthenticated()")
    public boolean saved(UUID id){return jdbc.queryForObject("select count(*) from saved_services where user_id=? and service_id=?",Long.class,tokens.getCurrentUserId(),id)>0;}
    @Transactional(readOnly=true) @PreAuthorize("isAuthenticated()")
    public PageResponse<ServiceResponse> savedList(int page,int size){
        if(page<0 || size<1 || size>100)throw new AppException(ErrorCode.INVALID_KEY);
        var user=tokens.getCurrentUserId();
        String where=" from saved_services f join services s on s.service_id=f.service_id where f.user_id=? and s.is_deleted=0 and not s.moderation_hidden and s.status='PUBLISHED'";
        long total=jdbc.queryForObject("select count(*)"+where,Long.class,user);
        var ids=jdbc.query("select s.service_id"+where+" order by f.created_at desc,s.service_id limit ? offset ?",(rs,n)->rs.getObject(1,UUID.class),user,size,(long)page*size);
        var byId=new HashMap<UUID,Service>();services.findAllById(ids).forEach(s->byId.put(s.getServiceId(),s));
        return PageResponse.<ServiceResponse>builder().currentPage(page).pageSize(size).totalElements(total).totalPages((int)((total+size-1)/size))
            .data(ids.stream().filter(byId::containsKey).map(id->mapper.toServiceResponse(byId.get(id))).toList()).build();
    }
    @Transactional(readOnly=true) @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public PageResponse<ServiceResponse> moderationQueue(int page,int size){
        return moderationQueue(page, size, null, null);
    }
    @Transactional(readOnly=true) @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public PageResponse<ServiceResponse> moderationQueue(int page,int size,String query,Boolean hidden){
        if(page<0 || size<1 || size>100)throw new AppException(ErrorCode.INVALID_KEY);
        String term = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        var spec = (org.springframework.data.jpa.domain.Specification<Service>) (root, q, cb) -> {
            var preds = new ArrayList<jakarta.persistence.criteria.Predicate>();
            if (hidden != null) preds.add(cb.equal(root.get("moderationHidden"), hidden));
            if (!term.isEmpty()) {
                String pattern = "%" + term.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
                preds.add(cb.or(
                        cb.like(cb.lower(root.get("title")), pattern, '!'),
                        cb.like(cb.lower(root.get("slug")), pattern, '!')
                ));
            }
            return cb.and(preds.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        var result=services.findAll(spec, PageRequest.of(page,size,Sort.by("createdAt","serviceId").descending()));
        return PageResponse.<ServiceResponse>builder().currentPage(page).pageSize(size).totalElements(result.getTotalElements()).totalPages(result.getTotalPages())
            .data(result.stream().map(mapper::toServiceResponse).toList()).build();
    }
    @Transactional @PreAuthorize("hasRole('ADMIN')")
    public ServiceResponse moderate(UUID id,boolean hidden,long version,String reason){
        String effectiveReason = (reason == null || reason.isBlank())
                ? (hidden ? null : "SERVICE_RESTORED")
                : reason.strip();
        if(effectiveReason == null || effectiveReason.length()>1000)throw new AppException(ErrorCode.INVALID_KEY);
        var service=services.findByIdForRatingUpdate(id).orElseThrow(()->new AppException(ErrorCode.SERVICE_NOT_EXISTED));
        boolean before=service.isModerationHidden();
        if(jdbc.update("update services set moderation_hidden=?,moderation_reason=?,moderation_version=moderation_version+1 where service_id=? and moderation_version=?",hidden,effectiveReason,id,version)!=1)throw new AppException(ErrorCode.CATALOG_STATE_CONFLICT);
        em.refresh(service);
        audit.record(AdminAction.builder().action(AdminActionType.SERVICE_MODERATED).targetType("SERVICE").targetId(id).reason(effectiveReason)
            .beforeState(Map.of("hidden",before)).afterState(Map.of("hidden",hidden)).build());
        return mapper.toServiceResponse(service);
    }

    @Transactional(readOnly = true) @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public ServiceResponse moderationDetails(UUID id) {
        return services.findById(id).map(mapper::toServiceResponse)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));
    }

    public record InternalModerationResult(UUID serviceId, UUID providerId, boolean hidden, long moderationVersion) {}

    @Transactional(readOnly = true)
    public InternalModerationResult moderationState(UUID id) {
        var service = services.findById(id).orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));
        return new InternalModerationResult(id, service.getProviderId(), service.isModerationHidden(), service.getModerationVersion());
    }

    @Transactional
    public InternalModerationResult moderateInternal(UUID id, boolean hidden, Long expectedVersion, UUID actorId, String reason) {
        String effectiveReason = (reason == null || reason.isBlank())
                ? (hidden ? "REPORT_MODERATION_HIDE" : "SERVICE_RESTORED")
                : reason.strip();
        if (effectiveReason.length() > 1000) throw new AppException(ErrorCode.INVALID_KEY);
        var service = services.findByIdForRatingUpdate(id)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));
        long currentVersion = service.getModerationVersion();
        if (expectedVersion != null && currentVersion != expectedVersion) {
            throw new AppException(ErrorCode.CATALOG_STATE_CONFLICT);
        }
        boolean before = service.isModerationHidden();
        if (before != hidden) {
            if (jdbc.update(
                    "update services set moderation_hidden=?,moderation_reason=?,moderation_version=moderation_version+1 where service_id=? and moderation_version=?",
                    hidden, effectiveReason, id, currentVersion) != 1) {
                throw new AppException(ErrorCode.CATALOG_STATE_CONFLICT);
            }
            em.refresh(service);
            audit.recordAsActor(actorId, "ADMIN", AdminAction.builder()
                    .action(AdminActionType.SERVICE_MODERATED)
                    .targetType("SERVICE")
                    .targetId(id)
                    .reason(effectiveReason)
                    .beforeState(Map.of("hidden", before))
                    .afterState(Map.of("hidden", hidden))
                    .build());
        }
        return new InternalModerationResult(service.getServiceId(), service.getProviderId(), service.isModerationHidden(), service.getModerationVersion());
    }
    @Transactional @PreAuthorize("hasRole('PROVIDER')")
    public BookingSlotResponse blockSlot(UUID id,boolean blocked,String version){
        var slot=slots.findByIdForUpdate(id).orElseThrow(()->new AppException(ErrorCode.SERVICE_NOT_EXISTED));tokens.assertServiceOwner(slot.getService());
        var target=blocked?BookingStatus.BLOCKED:BookingStatus.AVAILABLE;
        if(!Objects.equals(slot.getVersion(),version) || !Set.of(BookingStatus.AVAILABLE,BookingStatus.BLOCKED).contains(slot.getStatus())
            || slot.getOrder()!=null || !slot.getStartedAt().isAfter(Instant.now())) throw new AppException(ErrorCode.CATALOG_STATE_CONFLICT);
        slot.setStatus(target);slot.setVersion(UUID.randomUUID().toString());slot.setUpdatedAt(Instant.now());
        return slotMapper.toBookingSlotResponse(slots.saveAndFlush(slot));
    }
}
