package com.workgo.identity.controller;
import com.workgo.identity.entity.SecuritySupportEvent;
import com.workgo.identity.entity.SecuritySupportRequest;
import com.workgo.identity.repository.SecuritySupportEventRepository;
import com.workgo.identity.repository.SecuritySupportRequestRepository;
import com.workgo.identity.dto.ApiResponse;import com.workgo.identity.Exception.*;
import com.workgo.identity.enumeration.AdminActionType;
import com.workgo.identity.service.SupportOutboundNotifier;
import com.workgo.identity.service.admin.AdminAction;
import com.workgo.identity.service.admin.AdminAuditService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;import org.springframework.security.access.prepost.PreAuthorize;import jakarta.validation.Valid;import jakarta.validation.constraints.*;import jakarta.servlet.http.HttpServletRequest;
import java.util.*;import java.time.Instant;
@RestController
public class SecuritySupportController {
 private final SecuritySupportRequestRepository rows;
 private final SecuritySupportEventRepository events;
 private final AdminAuditService audit;
 private final ObjectProvider<SupportOutboundNotifier> outboundNotifier;
 private final Map<String,Deque<Instant>> rate=new LinkedHashMap<>();

 @Autowired
 public SecuritySupportController(SecuritySupportRequestRepository rows,
                                  SecuritySupportEventRepository events,
                                  AdminAuditService audit,
                                  ObjectProvider<SupportOutboundNotifier> outboundNotifier) {
  this.rows = rows;
  this.events = events;
  this.audit = audit;
  this.outboundNotifier = outboundNotifier;
 }

 public SecuritySupportController(SecuritySupportRequestRepository rows,
                                  SecuritySupportEventRepository events,
                                  AdminAuditService audit) {
  this(rows, events, audit, null);
 }
 public record Create(@Email @NotBlank @Size(max=254)String contact,@NotBlank @Size(max=2000)String description){}
 public record Receipt(UUID id,String status){}
 public record ResolveSecuritySupportRequest(@NotBlank String status,@NotBlank @Size(max=1000)String resolutionNote){}
 public record SupportCaseActionRequest(@NotBlank String action,@NotNull Long expectedVersion,@Size(max=2000) String note){}
 @PostMapping("/support/security-access")
 public synchronized ApiResponse<Receipt> create(@Valid @RequestBody Create req,HttpServletRequest http){
  var now=Instant.now();var timestamps=rate.computeIfAbsent(http.getRemoteAddr()+":"+req.contact().strip().toLowerCase(Locale.ROOT),key->new ArrayDeque<>());
  timestamps.removeIf(t->t.isBefore(now.minusSeconds(3600)));if(timestamps.size()>=5)throw new AppException(ErrorCode.SECURITY_SUPPORT_RATE_LIMIT);
  if(rate.size()>10000)rate.remove(rate.keySet().iterator().next());timestamps.add(now);
  var r=new SecuritySupportRequest();r.setContact(req.contact().strip());r.setDescription(req.description().strip());r=rows.saveAndFlush(r);
  return ApiResponse.<Receipt>builder().code(1000).result(new Receipt(r.getId(),r.getStatus())).build();
 }
 @GetMapping("/admin/security-support")@PreAuthorize("hasRole('SUPER_ADMIN')")
 public ApiResponse<List<SecuritySupportRequest>> list(@RequestParam(defaultValue="OPEN") String status){
  String normalized=status==null?"OPEN":status.strip().toUpperCase(Locale.ROOT);
  List<SecuritySupportRequest> result;
  if("ALL".equals(normalized)){
   result=rows.findTop100ByOrderByCreatedAtDesc();
  }else if("OPEN".equals(normalized)){
   result=rows.findTop100ByStatusOrderByCreatedAtAsc(normalized);
  }else if(Set.of("RESOLVED","REJECTED").contains(normalized)){
   result=rows.findTop100ByStatusOrderByResolvedAtDescCreatedAtDesc(normalized);
  }else{
   throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
  }
  return ApiResponse.<List<SecuritySupportRequest>>builder().code(1000).result(result).build();
 }
 @PostMapping("/admin/security-support/{id}/resolve")@PreAuthorize("hasRole('SUPER_ADMIN')")@Transactional
 public ApiResponse<SecuritySupportRequest> resolve(@PathVariable UUID id,@Valid @RequestBody ResolveSecuritySupportRequest req){
  String targetStatus=req.status().strip().toUpperCase(Locale.ROOT);
  if(!Set.of("RESOLVED","REJECTED").contains(targetStatus)) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
  String note=req.resolutionNote().strip();
  if(note.isEmpty()||note.length()>1000) throw new AppException(ErrorCode.REASON_REQUIRED);
  var auth=SecurityContextHolder.getContext().getAuthentication();
  if(auth==null||!(auth.getPrincipal() instanceof Jwt jwt)||jwt.getClaimAsString("userId")==null){
   throw new AppException(ErrorCode.UNAUTHENTICATED);
  }
  UUID actorId=UUID.fromString(jwt.getClaimAsString("userId"));
  var row=rows.lock(id).orElseThrow(()->new AppException(ErrorCode.SECURITY_SUPPORT_NOT_EXISTED));
  if(!"OPEN".equals(row.getStatus())) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
  row.setStatus(targetStatus);
  row.setResolvedAt(Instant.now());
  row.setResolvedBy(actorId);
  row.setResolutionNote(note);
  row=rows.saveAndFlush(row);
  audit.record(AdminAction.builder()
          .action(AdminActionType.SECURITY_SUPPORT_RESOLVED)
          .targetType("SECURITY_SUPPORT")
          .targetId(row.getId())
          .reason(note)
          .beforeState(Map.of("status","OPEN"))
          .afterState(Map.of("status",targetStatus))
          .build());
  return ApiResponse.<SecuritySupportRequest>builder().code(1000).result(row).build();
 }

 @GetMapping("/admin/support-cases")
 @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
 public ApiResponse<List<SecuritySupportRequest>> listCases(
         @RequestParam(required=false) String status,
         @RequestParam(defaultValue="0") int page,
         @RequestParam(defaultValue="100") int size){
  boolean superAdmin=isSuperAdmin();
  UUID actorId=currentUserId();
  int safePage=Math.max(0,page);
  int safeSize=Math.max(1,Math.min(size,100));
  String normalized=(status==null || status.isBlank() || "ALL".equalsIgnoreCase(status.strip()))
          ? null
          : status.strip().toUpperCase(Locale.ROOT);
  PageRequest pageable=PageRequest.of(safePage,safeSize);
  List<SecuritySupportRequest> base=superAdmin
          ? rows.findEscalatedCases(normalized,pageable)
          : rows.findAdminCases(actorId,normalized,pageable);
  return ApiResponse.<List<SecuritySupportRequest>>builder().code(1000).result(base).build();
 }

 @GetMapping("/admin/support-cases/{id}/events")
 @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
 public ApiResponse<List<SecuritySupportEvent>> caseEvents(@PathVariable UUID id){
  var row=rows.findById(id).orElseThrow(()->new AppException(ErrorCode.SECURITY_SUPPORT_NOT_EXISTED));
  if(!canViewCase(row,isSuperAdmin(),currentUserId())){
   throw new AppException(ErrorCode.UNAUTHORIZED);
  }
  return ApiResponse.<List<SecuritySupportEvent>>builder().code(1000).result(events.findByCaseIdOrderByCreatedAtAsc(id)).build();
 }

 private boolean canViewCase(SecuritySupportRequest row,boolean superAdmin,UUID actorId){
  if(superAdmin){
   return row.getEscalatedAt()!=null;
  }
  return row.getEscalatedAt()==null
          || Objects.equals(actorId,row.getReceivedBy())
          || Objects.equals(actorId,row.getEscalatedBy());
 }

 @PostMapping("/admin/support-cases/{id}/actions")
 @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
 @Transactional
 public ApiResponse<SecuritySupportRequest> actOnCase(@PathVariable UUID id,@Valid @RequestBody SupportCaseActionRequest req){
  boolean superAdmin=isSuperAdmin();
  UUID actorId=currentUserId();
  String actorLabel=currentActorLabel();
  String action=req.action().strip().toUpperCase(Locale.ROOT);
  String note=req.note()==null?"":req.note().strip();
  var row=rows.lock(id).orElseThrow(()->new AppException(ErrorCode.SECURITY_SUPPORT_NOT_EXISTED));
  if(row.getVersion()!=null && !Objects.equals(row.getVersion(),req.expectedVersion())){
   throw new AppException(ErrorCode.STALE_VERSION);
  }
  boolean escalated=row.getEscalatedAt()!=null;
  if(superAdmin && !escalated){
   throw new AppException(ErrorCode.UNAUTHORIZED);
  }
  if(!superAdmin && escalated){
   throw new AppException(ErrorCode.UNAUTHORIZED);
  }
  String before=row.getStatus();
  Instant now=Instant.now();
  String visibility="INTERNAL";
  switch(action){
   case "RECEIVE" -> {
    if(!"OPEN".equals(before)) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
    row.setStatus("RECEIVED");
    row.setReceivedBy(actorId);
    row.setReceivedAt(now);
   }
   case "REQUEST_INFO" -> {
    if(!Set.of("RECEIVED","ESCALATED").contains(before) || note.isEmpty()) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
    row.setStatus("AWAITING_USER");
    visibility="OUTBOUND";
   }
   case "RECORD_REPLY" -> {
    if(!"AWAITING_USER".equals(before) || note.isEmpty()) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
    row.setStatus(escalated?"ESCALATED":"RECEIVED");
   }
   case "ESCALATE" -> {
    if(superAdmin || !Set.of("RECEIVED","AWAITING_USER").contains(before)) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
    row.setStatus("ESCALATED");
    row.setAssignedTeam("SUPER_ADMIN");
    row.setEscalatedAt(now);
    row.setEscalatedBy(actorId);
   }
   case "RESOLVE" -> {
    if(!Set.of("RECEIVED","ESCALATED").contains(before) || note.isEmpty()) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
    row.setStatus("RESOLVED");
    row.setResolvedAt(now);
    row.setResolvedBy(actorId);
    row.setResolutionNote(note.length()>1000?note.substring(0,1000):note);
    visibility="OUTBOUND";
   }
   case "REJECT" -> {
    if(!Set.of("RECEIVED","ESCALATED").contains(before) || note.isEmpty()) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
    row.setStatus("REJECTED");
    row.setResolvedAt(now);
    row.setResolvedBy(actorId);
    row.setResolutionNote(note.length()>1000?note.substring(0,1000):note);
    visibility="OUTBOUND";
   }
   default -> throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
  }
  row.setUpdatedAt(now);
  row=rows.saveAndFlush(row);

  SecuritySupportEvent ev=new SecuritySupportEvent();
  ev.setCaseId(row.getId());
  ev.setActorId("RECORD_REPLY".equals(action)?null:actorId);
  ev.setActorLabel("RECORD_REPLY".equals(action)?row.getContact():actorLabel);
  ev.setAction(action);
  ev.setVisibility(visibility);
  ev.setMessage(note.isEmpty()?action:note);
  ev.setCreatedAt(now);
  events.save(ev);

  if("OUTBOUND".equals(visibility) && outboundNotifier!=null){
   SupportOutboundNotifier notifier=outboundNotifier.getIfAvailable();
   if(notifier!=null){
    notifier.dispatch(row,action,ev.getMessage());
   }
  }

  audit.record(AdminAction.builder()
          .action(AdminActionType.SUPPORT_CASE_UPDATED)
          .targetType("SECURITY_SUPPORT")
          .targetId(row.getId())
          .reason(note.isEmpty()?action:(note.length()>500?note.substring(0,500):note))
          .beforeState(Map.of("status",before))
          .afterState(Map.of("status",row.getStatus(),"assignedTeam",row.getAssignedTeam()))
          .build());
  return ApiResponse.<SecuritySupportRequest>builder().code(1000).result(row).build();
 }

 private boolean isSuperAdmin(){
  var auth=SecurityContextHolder.getContext().getAuthentication();
  return auth!=null && auth.getAuthorities().stream().anyMatch(a->"ROLE_SUPER_ADMIN".equals(a.getAuthority()));
 }

 private UUID currentUserId(){
  var auth=SecurityContextHolder.getContext().getAuthentication();
  if(auth==null || !(auth.getPrincipal() instanceof Jwt jwt) || jwt.getClaimAsString("userId")==null){
   throw new AppException(ErrorCode.UNAUTHENTICATED);
  }
  return UUID.fromString(jwt.getClaimAsString("userId"));
 }

 private String currentActorLabel(){
  var auth=SecurityContextHolder.getContext().getAuthentication();
  if(auth!=null && auth.getPrincipal() instanceof Jwt jwt && jwt.getSubject()!=null){
   return jwt.getSubject();
  }
  return "ADMIN";
 }
}
