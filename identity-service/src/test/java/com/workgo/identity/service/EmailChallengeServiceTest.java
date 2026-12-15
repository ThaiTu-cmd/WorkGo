package com.workgo.identity.service;
import com.workgo.identity.Exception.AppException;
import com.workgo.identity.entity.*;
import com.workgo.identity.repository.*;
import com.workgo.identity.util.AttributeUtil;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmailChallengeServiceTest {
 EmailChallengeRepository rows=mock(EmailChallengeRepository.class);UserRepository users=mock(UserRepository.class);
 RefreshSessionRepository sessions=mock(RefreshSessionRepository.class);PasswordEncoder passwords=mock(PasswordEncoder.class);
 AttributeUtil actor=mock(AttributeUtil.class);JavaMailSender sender=mock(JavaMailSender.class);JdbcTemplate jdbc=mock(JdbcTemplate.class);
 @SuppressWarnings("unchecked") ObjectProvider<JavaMailSender> mail=mock(ObjectProvider.class);
 Instant now=Instant.parse("2026-12-14T00:00:00Z");EmailChallengeService service;
 User user=User.builder().userId(UUID.randomUUID()).email("alice@example.test").authorizationVersion(3L).build();
 @BeforeEach void setup(){
  service=new EmailChallengeService(rows,users,sessions,passwords,actor,mail,Clock.fixed(now,ZoneOffset.UTC),jdbc);
  ReflectionTestUtils.setField(service,"enabled",true);ReflectionTestUtils.setField(service,"secret","01234567890123456789012345678901");ReflectionTestUtils.setField(service,"from","support@example.test");
  ReflectionTestUtils.setField(service,"host","smtp.example.test");
  when(mail.getIfAvailable()).thenReturn(sender);when(mail.getObject()).thenReturn(sender);when(actor.getCurrentUser()).thenReturn(user);
  when(users.findByIdentifierIgnoreCase("alice@example.test")).thenReturn(Optional.of(user));when(users.lockActiveById(user.getUserId())).thenReturn(Optional.of(user));
  when(rows.save(any())).thenAnswer(i->{EmailChallenge c=i.getArgument(0);when(rows.findById(c.getId())).thenReturn(Optional.of(c));when(rows.lock(c.getId())).thenReturn(Optional.of(c));return c;});
 }
 String deliveredCode(UUID id){service.deliver(id);var captor=org.mockito.ArgumentCaptor.forClass(SimpleMailMessage.class);verify(sender).send(captor.capture());return captor.getValue().getText().split(": ")[1].substring(0,6);}
 @Test void resetIsOneTimeAndRevokesAllSessions(){
  var receipt=service.request(user.getEmail(),false);var c=rows.findById(receipt.challengeId()).orElseThrow();String encrypted=c.getEncryptedCode();String code=deliveredCode(c.getId());assertFalse(encrypted.contains(code));assertNotEquals(code,c.getCodeHash());
  when(passwords.encode("new-password")).thenReturn("encoded");service.confirm(c.getId(),code,"new-password",false);
  assertEquals("encoded",user.getPassword());assertEquals(4,user.getAuthorizationVersion());verify(sessions).revokeAllForUser(user.getUserId());
  assertThrows(AppException.class,()->service.confirm(c.getId(),code,"other-pass",false));
 }
 @Test void wrongCodesConsumeAttemptsAndExpiredCodesFail(){
  var id=service.request(user.getEmail(),false).challengeId();var c=rows.findById(id).orElseThrow();String correct=deliveredCode(id);String wrong=correct.equals("000000")?"111111":"000000";
  for(int i=0;i<5;i++)assertThrows(AppException.class,()->service.confirm(id,wrong,"password8",false));
  assertEquals(5,c.getAttempts());assertThrows(AppException.class,()->service.confirm(id,correct,"password8",false));verifyNoInteractions(sessions);
  c.setAttempts(0);c.setExpiresAt(now);assertThrows(AppException.class,()->service.confirm(id,correct,"password8",false));
 }
 @Test void verifyChecksOwnerPurposeAndEmailSnapshot(){
  var id=service.request(null,true).challengeId();String code=deliveredCode(id);
  assertThrows(AppException.class,()->service.confirm(id,code,"password8",false));
  when(actor.getCurrentUser()).thenReturn(User.builder().userId(UUID.randomUUID()).build());assertThrows(AppException.class,()->service.confirm(id,code,null,true));
  when(actor.getCurrentUser()).thenReturn(user);user.setEmail("changed@example.test");assertThrows(AppException.class,()->service.confirm(id,code,null,true));assertNull(user.getEmailVerifiedAt());
 }
 @Test void unknownAddressGetsSameReceiptButNoEmailOrReset(){
  var receipt=service.request("unknown@example.test",false);service.deliver(receipt.challengeId());verifyNoInteractions(sender);
  assertThrows(AppException.class,()->service.confirm(receipt.challengeId(),"123456","password8",false));verifyNoInteractions(sessions);
 }
 @Test void cooldownAndMissingConfigDoNotSend(){
  when(rows.countByEmailAndCreatedAtAfter(eq(user.getEmail()),any())).thenReturn(1L);
  assertThrows(AppException.class,()->service.request(user.getEmail(),false));verify(rows,never()).save(any());
  ReflectionTestUtils.setField(service,"enabled",false);assertThrows(AppException.class,()->service.request(user.getEmail(),false));verifyNoInteractions(sender);
 }
}
