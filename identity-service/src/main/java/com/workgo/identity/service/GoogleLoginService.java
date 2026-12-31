package com.workgo.identity.service;
import com.nimbusds.jose.JOSEException;
import com.workgo.identity.Exception.*;
import com.workgo.identity.entity.*;
import com.workgo.identity.enumeration.*;
import com.workgo.identity.repository.*;
import com.workgo.identity.util.AllowedUrls;
import com.workgo.identity.dto.response.AuthenticationResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

@Service @RequiredArgsConstructor
public class GoogleLoginService {
 private final GoogleLoginFlowRepository flows;
 private final GoogleIdentityClient google;
 private final UserRepository users;
 private final RoleRepository roles;
 private final UserRoleRepository userRoles;
 private final PasswordEncoder passwords;
 private final AuthenticationService auth;
 private final Clock clock;
 private final JdbcTemplate jdbc;
 @Value("${auth.google.web-origin:}") private String webOrigin;
 private static final SecureRandom RANDOM=new SecureRandom();
 public record Start(UUID flowId,String authorizationUrl){}
 @Transactional public Start start(String clientChallenge,String channel,String locale){
  if(!google.available()||!AllowedUrls.webOrigin(webOrigin))throw new AppException(ErrorCode.AUTH_INTEGRATION_UNAVAILABLE);
  if(clientChallenge==null||!clientChallenge.matches("[A-Za-z0-9_-]{43}")||channel==null||locale==null||!Set.of("WEB","ANDROID").contains(channel)||!Set.of("vi","en").contains(locale))throw invalid();
  jdbc.execute("select pg_advisory_xact_lock(739214610)");if(flows.countByCreatedAtAfter(clock.instant().minusSeconds(3600))>=300)throw new AppException(ErrorCode.OTP_RATE_LIMITED);
  String state=random();var f=new GoogleLoginFlow();f.setId(UUID.randomUUID());f.setStateHash(hash(state));f.setNonce(random());f.setGoogleVerifier(random());
  f.setClientChallenge(clientChallenge);f.setChannel(channel);f.setLocale(locale);f.setStatus("STARTED");f.setCreatedAt(clock.instant());f.setExpiresAt(clock.instant().plusSeconds(300));flows.save(f);
  return new Start(f.getId(),google.authorizationUrl(state,f.getNonce(),f.getGoogleVerifier()));
 }
 @Transactional(noRollbackFor=AppException.class) public String callback(String state,String code,String error){
  if(state==null||!state.matches("[A-Za-z0-9_-]{43}"))throw invalid();
  var f=flows.lockState(hash(state)).orElseThrow(GoogleLoginService::invalid);
  if(!"STARTED".equals(f.getStatus())||!clock.instant().isBefore(f.getExpiresAt()))throw invalid();
  f.setStatus("REJECTED");
  String destination="ANDROID".equals(f.getChannel())?"workgo://auth/google-callback?":webOrigin+"/"+f.getLocale()+"?page=google-callback&";
  if(error!=null||code==null)return destination+"flowId="+f.getId()+"&error=googleRejected";
  GoogleIdentityClient.Identity identity;
  try{identity=google.exchange(code,f.getGoogleVerifier(),f.getNonce());}catch(AppException e){return destination+"flowId="+f.getId()+"&error=googleRejected";}
  var user=users.findByGoogleSubject(identity.subject()).orElse(null);
  if(user==null){
   jdbc.queryForObject("select pg_advisory_xact_lock(hashtext(?))",Object.class,"google-email:"+identity.email());
   // Existing password accounts must prove their own credentials; never auto-link by email.
   if(users.existsByEmailIgnoreCase(identity.email()))return destination+"flowId="+f.getId()+"&error=accountExists";
   user=users.saveAndFlush(User.builder().userName("google_"+hash(identity.subject()).substring(0,24)).email(identity.email()).googleSubject(identity.subject())
    .emailVerifiedAt(clock.instant()).firstName(identity.firstName()).lastName(identity.lastName()).password(passwords.encode(random())).status(UserStatus.ACTIVE).build());
   var role=UserRole.builder().user(user).role(roles.getOrCreate(RoleName.CLIENT)).grantedAt(clock.instant()).userNameHost("System").build();userRoles.save(role);user.getUserRoles().add(role);users.save(user);
  }
  String ticket=random();f.setTicketHash(hash(ticket));f.setUserId(user.getUserId());f.setStatus("READY");f.setExpiresAt(clock.instant().plusSeconds(60));f.setGoogleVerifier("");
  return destination+"flowId="+f.getId()+"&ticket="+ticket;
 }
 @Transactional(rollbackFor=Exception.class) public AuthenticationResponse exchange(UUID id,String ticket,String verifier)throws JOSEException{
  if(id==null||ticket==null||!ticket.matches("[A-Za-z0-9_-]{43}")||verifier==null||!verifier.matches("[A-Za-z0-9_-]{43,128}"))throw invalid();
  var f=flows.lock(id).orElseThrow(GoogleLoginService::invalid);
  if(!"READY".equals(f.getStatus())||!clock.instant().isBefore(f.getExpiresAt())||!secureEqual(f.getTicketHash(),hash(ticket))||!secureEqual(f.getClientChallenge(),challenge(verifier)))throw invalid();
  f.setStatus("CONSUMED");f.setTicketHash(null);return auth.authenticateGoogleUser(f.getUserId());
 }
 static String challenge(String verifier){return Base64.getUrlEncoder().withoutPadding().encodeToString(digest(verifier));}
 private static String hash(String value){return HexFormat.of().formatHex(digest(value));}
 private static byte[] digest(String value){try{return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));}catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}}
 private static String random(){byte[] bytes=new byte[32];RANDOM.nextBytes(bytes);return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);}
 private static boolean secureEqual(String a,String b){return a!=null&&b!=null&&MessageDigest.isEqual(a.getBytes(StandardCharsets.US_ASCII),b.getBytes(StandardCharsets.US_ASCII));}
 private static AppException invalid(){return new AppException(ErrorCode.UNAUTHENTICATED);}
}
