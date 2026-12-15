package com.workgo.identity.service;
import com.workgo.identity.Exception.AppException;
import com.workgo.identity.entity.*;
import com.workgo.identity.repository.*;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GoogleLoginServiceTest {
 GoogleLoginFlowRepository rows=mock(GoogleLoginFlowRepository.class);GoogleIdentityClient google=mock(GoogleIdentityClient.class);
 UserRepository users=mock(UserRepository.class);RoleRepository roles=mock(RoleRepository.class);UserRoleRepository userRoles=mock(UserRoleRepository.class);
 PasswordEncoder passwords=mock(PasswordEncoder.class);AuthenticationService auth=mock(AuthenticationService.class);JdbcTemplate jdbc=mock(JdbcTemplate.class);
 Instant now=Instant.parse("2026-12-14T00:00:00Z");GoogleLoginService service;
 String verifier="abcdefghijklmnopqrstuvwxyzyxwvutsrqponmlkjihg";GoogleLoginFlow flow;
 @BeforeEach void setup(){
  service=new GoogleLoginService(rows,google,users,roles,userRoles,passwords,auth,Clock.fixed(now,ZoneOffset.UTC),jdbc);
  ReflectionTestUtils.setField(service,"webOrigin","https://workgo.example.test");when(google.available()).thenReturn(true);
  when(rows.save(any())).thenAnswer(i->{flow=i.getArgument(0);when(rows.lock(flow.getId())).thenReturn(Optional.of(flow));when(rows.lockState(flow.getStateHash())).thenReturn(Optional.of(flow));return flow;});
 }
 String begin(){service.start(GoogleLoginService.challenge(verifier),"WEB","vi");var state=ArgumentCaptor.forClass(String.class);verify(google).authorizationUrl(state.capture(),anyString(),anyString());return state.getValue();}
 @Test void callbackRejectsEmailAutoLink(){
  String state=begin();when(google.exchange(anyString(),anyString(),anyString())).thenReturn(new GoogleIdentityClient.Identity("sub","alice@example.test","A","B"));
  when(users.existsByEmailIgnoreCase("alice@example.test")).thenReturn(true);
  assertTrue(service.callback(state,"code",null).endsWith("error=accountExists"));verify(users,never()).saveAndFlush(any());assertEquals("REJECTED",flow.getStatus());
 }
 @Test void ticketIsBoundToVerifierAndSingleUse()throws Exception{
  String state=begin();var user=User.builder().userId(UUID.randomUUID()).googleSubject("sub").build();
  when(google.exchange(anyString(),anyString(),anyString())).thenReturn(new GoogleIdentityClient.Identity("sub","alice@example.test","A","B"));when(users.findByGoogleSubject("sub")).thenReturn(Optional.of(user));
  String redirect=service.callback(state,"code",null);String ticket=redirect.substring(redirect.indexOf("&ticket=")+8);
  assertTrue(redirect.startsWith("https://workgo.example.test/vi?page=google-callback&"));assertFalse(redirect.contains("refreshToken"));
  assertThrows(AppException.class,()->service.exchange(flow.getId(),ticket,"z".repeat(43)));verifyNoInteractions(auth);
  service.exchange(flow.getId(),ticket,verifier);verify(auth).authenticateGoogleUser(user.getUserId());assertEquals("CONSUMED",flow.getStatus());
  assertThrows(AppException.class,()->service.exchange(flow.getId(),ticket,verifier));
 }
 @Test void expiredOrReplayedStatesAndInvalidChannelFail(){
  assertThrows(AppException.class,()->service.start(GoogleLoginService.challenge(verifier),"https://evil.test","vi"));
  String state=begin();flow.setExpiresAt(now);assertThrows(AppException.class,()->service.callback(state,"code",null));verify(google,never()).exchange(any(),any(),any());
  flow.setExpiresAt(now.plusSeconds(300));flow.setStatus("READY");assertThrows(AppException.class,()->service.callback(state,"code",null));
 }
 @Test void androidUsesFixedCallbackAndProviderErrorsDoNotIssueTickets(){
  service.start(GoogleLoginService.challenge(verifier),"ANDROID","en");var state=ArgumentCaptor.forClass(String.class);verify(google).authorizationUrl(state.capture(),anyString(),anyString());
  assertEquals("workgo://auth/google-callback?flowId="+flow.getId()+"&error=googleRejected",service.callback(state.getValue(),null,"access_denied"));assertNull(flow.getTicketHash());verifyNoInteractions(auth);
 }
}
