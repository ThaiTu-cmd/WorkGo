package com.workgo.communication.configuration;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class WebSocketAuthChannelInterceptorTest {
 @Test void frameworkDisconnectMayHaveImmutableHeaders(){
  var interceptor=new WebSocketAuthChannelInterceptor(mock(IdentityTokenIntrospector.class),mock(CustomJwtDecoder.class),mock(JwtAuthenticationConverter.class),mock(ConversationMembershipChecker.class),mock(WebSocketSessionRegistry.class));
  var headers=StompHeaderAccessor.create(StompCommand.DISCONNECT);headers.setSessionId("closed-session");
  var message=MessageBuilder.createMessage(new byte[0],headers.getMessageHeaders());assertFalse(headers.isMutable());
  assertSame(message,interceptor.preSend(message,mock(org.springframework.messaging.MessageChannel.class)));
 }
}
