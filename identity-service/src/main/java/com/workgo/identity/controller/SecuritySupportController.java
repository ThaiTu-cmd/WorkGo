package com.workgo.identity.controller;
import com.workgo.identity.entity.SecuritySupportRequest;import com.workgo.identity.repository.SecuritySupportRequestRepository;
import com.workgo.identity.dto.ApiResponse;import com.workgo.identity.Exception.*;
import com.workgo.identity.enumeration.AdminActionType;
import com.workgo.identity.service.admin.AdminAction;
import com.workgo.identity.service.admin.AdminAuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;import org.springframework.security.access.prepost.PreAuthorize;import jakarta.validation.Valid;import jakarta.validation.constraints.*;import jakarta.servlet.http.HttpServletRequest;
import java.util.*;import java.time.Instant;
@RestController @RequiredArgsConstructor
public class SecuritySupportController {
 private final SecuritySupportRequestRepository rows;
 private final AdminAuditService audit;
 private final Map<String,Deque<Instant>> rate=new LinkedHashMap<>();
 public record Create(@Email @NotBlank @Size(max=254)String contact,@NotBlank @Size(max=2000)String description){}
 public record Receipt(UUID id,String status){}
 public record ResolveSecuritySupportRequest(@NotBlank String status,@NotBlank @Size(max=1000)String resolutionNote){}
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
}
