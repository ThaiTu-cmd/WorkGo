package com.workgo.identity.service;

import com.workgo.identity.Exception.*;
import com.workgo.identity.entity.EmailChallenge;
import com.workgo.identity.enumeration.UserStatus;
import com.workgo.identity.repository.*;
import com.workgo.identity.util.AttributeUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

@Service @RequiredArgsConstructor
public class EmailChallengeService {
 private final EmailChallengeRepository challenges;
 private final UserRepository users;
 private final RefreshSessionRepository sessions;
 private final PasswordEncoder passwords;
 private final AttributeUtil actor;
 private final ObjectProvider<JavaMailSender> mail;
 private final Clock clock;
 private final JdbcTemplate jdbc;
 private static final SecureRandom RANDOM=new SecureRandom();
 @Value("${auth.email.enabled:false}") private boolean enabled;
 @Value("${auth.email.secret:}") private String secret;
 @Value("${auth.email.from:}") private String from;
 @Value("${spring.mail.host:}") private String host;
 public enum Purpose { VERIFY_EMAIL, RESET_PASSWORD, REGISTER_EMAIL }
 public record Receipt(UUID challengeId,Instant expiresAt,int resendAfterSeconds) {}

 @Transactional
 public Receipt request(String address,Purpose purpose){
  configured();
  boolean verifyEmail=purpose==Purpose.VERIFY_EMAIL;
  String email=verifyEmail?actor.getCurrentUser().getEmail():address;
  if(email==null || email.length()>254 || !email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw new AppException(ErrorCode.INVALID_KEY);
  email=email.strip().toLowerCase(Locale.ROOT);
  // One DB lock bounds delivery abuse across replicas, including unknown addresses.
  jdbc.execute("select pg_advisory_xact_lock(739214609)");
  Instant now=clock.instant();
  if(challenges.countByEmailAndCreatedAtAfter(email,now.minusSeconds(60))>0
    || challenges.countByEmailAndCreatedAtAfter(email,now.minusSeconds(3600))>=6
    || challenges.countByCreatedAtAfter(now.minusSeconds(3600))>=300)throw new AppException(ErrorCode.OTP_RATE_LIMITED);
  var user=verifyEmail?Optional.of(actor.getCurrentUser()):users.findByIdentifierIgnoreCase(email).filter(u->emailEquals(u.getEmail(),address)
    && (purpose!=Purpose.REGISTER_EMAIL || u.getStatus()==UserStatus.ACTIVE && u.isEmailVerificationRequired()));
  UUID id=UUID.randomUUID(); String code=String.format(Locale.ROOT,"%06d",RANDOM.nextInt(1_000_000));
  var c=new EmailChallenge();c.setId(id);c.setUserId(user.map(u->u.getUserId()).orElse(null));c.setEmail(email);
  c.setPurpose(purpose.name());c.setCreatedAt(now);c.setExpiresAt(now.plusSeconds(300));
  c.setCodeHash(hash(id,code));c.setEncryptedCode(crypt(code,true));challenges.save(c);
  return new Receipt(id,c.getExpiresAt(),60);
 }
 @Transactional(noRollbackFor=AppException.class)
 public void confirm(UUID id,String code,String newPassword,Purpose purpose){
  configured();
  boolean verifyEmail=purpose==Purpose.VERIFY_EMAIL, reset=purpose==Purpose.RESET_PASSWORD;
  if(id==null || code==null || !code.matches("[0-9]{6}"))throw new AppException(ErrorCode.OTP_INVALID);
  if(reset)PasswordPolicy.validate(newPassword);
  // Match password-change lock ordering: user first, then dependent credentials.
  // Chi doc userId: nap ca entity truoc khi khoa se lam lock() tra ve attempts/consumedAt cu.
  var user=challenges.findUserId(id).flatMap(users::lockActiveById).orElse(null);
  var c=challenges.lock(id).orElseThrow(()->new AppException(ErrorCode.OTP_INVALID));
  if(c.getConsumedAt()!=null || c.getAttempts()>=5 || !clock.instant().isBefore(c.getExpiresAt())
    || !c.getPurpose().equals(purpose.name()))throw new AppException(ErrorCode.OTP_INVALID);
  if(verifyEmail && (user==null || !user.getUserId().equals(actor.getCurrentUser().getUserId())))throw new AppException(ErrorCode.OTP_INVALID);
  c.setAttempts(c.getAttempts()+1);
  if(user==null || !emailEquals(user.getEmail(),c.getEmail()) || !MessageDigest.isEqual(hash(id,code).getBytes(StandardCharsets.US_ASCII),c.getCodeHash().getBytes(StandardCharsets.US_ASCII))){challenges.saveAndFlush(c);throw new AppException(ErrorCode.OTP_INVALID);}
  c.setConsumedAt(clock.instant());c.setEncryptedCode("");challenges.saveAndFlush(c);
  user.setEmailVerifiedAt(clock.instant());user.setEmailVerificationRequired(false);
  if(reset){user.setPassword(passwords.encode(newPassword));user.setAuthorizationVersion(user.getAuthorizationVersion()+1);sessions.revokeAllForUser(user.getUserId());}
  users.saveAndFlush(user);
 }
 @Transactional
 public void deliver(UUID id){
  if(!available())return;
  var c=challenges.lock(id).orElse(null);
  if(c==null || c.getSentAt()!=null || c.getConsumedAt()!=null || c.getDeliveryAttempts()>=3 || !clock.instant().isBefore(c.getExpiresAt()))return;
  c.setDeliveryAttempts(c.getDeliveryAttempts()+1);
  if(c.getUserId()==null){c.setSentAt(clock.instant());c.setEncryptedCode("");return;}
  var message=new SimpleMailMessage();message.setFrom(from);message.setTo(c.getEmail());
  message.setSubject("WorkGo: "+subject(Purpose.valueOf(c.getPurpose())));
  message.setText("WorkGo code / Mã xác nhận: "+crypt(c.getEncryptedCode(),false)+"\nExpires in 5 minutes. Do not share. / Hết hạn sau 5 phút. Không chia sẻ mã.");
  try{mail.getObject().send(message);c.setSentAt(clock.instant());c.setEncryptedCode("");}
  catch(org.springframework.mail.MailException ignored){ /* Durable retry, never log a recipient or code. */ }
 }
 private static String subject(Purpose purpose){return switch(purpose){
  case VERIFY_EMAIL -> "Verify email / Xác thực email";
  case RESET_PASSWORD -> "Reset password / Đặt lại mật khẩu";
  case REGISTER_EMAIL -> "Confirm your account / Xác nhận tài khoản";};}
 public boolean available(){return enabled && secret!=null && secret.length()>=32 && from!=null && !from.isBlank() && host!=null && !host.isBlank() && mail.getIfAvailable()!=null;}
 private void configured(){if(!available())throw new AppException(ErrorCode.AUTH_INTEGRATION_UNAVAILABLE);}
 private boolean emailEquals(String a,String b){return a!=null && b!=null && a.strip().equalsIgnoreCase(b.strip());}
 private String hash(UUID id,String code){try{var mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));return HexFormat.of().formatHex(mac.doFinal((id+":"+code).getBytes(StandardCharsets.UTF_8)));}catch(GeneralSecurityException e){throw new IllegalStateException(e);}}
 private String crypt(String input,boolean encrypt){try{
  byte[] key=MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
  byte[] payload=encrypt?input.getBytes(StandardCharsets.UTF_8):Base64.getDecoder().decode(input);byte[] iv=new byte[12];
  if(encrypt)RANDOM.nextBytes(iv);else System.arraycopy(payload,0,iv,0,12);
  var cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(encrypt?Cipher.ENCRYPT_MODE:Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));
  if(!encrypt)return new String(cipher.doFinal(payload,12,payload.length-12),StandardCharsets.UTF_8);
  byte[] encrypted=cipher.doFinal(payload),out=Arrays.copyOf(iv,iv.length+encrypted.length);System.arraycopy(encrypted,0,out,iv.length,encrypted.length);return Base64.getEncoder().encodeToString(out);
 }catch(GeneralSecurityException|IllegalArgumentException e){throw new IllegalStateException("Email delivery payload unavailable");}}
}
