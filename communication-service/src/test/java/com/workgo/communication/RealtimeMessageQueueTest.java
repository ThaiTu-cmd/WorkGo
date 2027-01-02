package com.workgo.communication;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.communication.configuration.ConversationMembershipChecker;
import com.workgo.communication.configuration.CustomJwtDecoder;
import com.workgo.communication.configuration.IdentityTokenIntrospector;
import com.workgo.communication.configuration.WebSocketAuthChannelInterceptor;
import com.workgo.communication.configuration.WebSocketSessionRegistry;
import com.workgo.communication.dto.request.InternalNotificationCreateReq;
import com.workgo.communication.dto.response.MessageDto;
import com.workgo.communication.enumeration.MessageType;
import com.workgo.communication.service.RealtimePublisher;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RealtimeMessageQueueTest {

    @Test
    void allowsSubscribingToPersonalMessagesAndNotificationsQueues() {
        var introspector = mock(IdentityTokenIntrospector.class);
        var decoder = mock(CustomJwtDecoder.class);
        var converter = new JwtAuthenticationConverter();
        var membership = mock(ConversationMembershipChecker.class);
        var sessions = mock(WebSocketSessionRegistry.class);
        var channel = mock(MessageChannel.class);

        UUID userId = UUID.randomUUID();
        Jwt jwt = new Jwt("valid-token", Instant.now(), Instant.now().plusSeconds(300),
                Map.of("alg", "HS512"), Map.of("userId", userId.toString()));
        var auth = new JwtAuthenticationToken(jwt, List.of(), userId.toString());

        when(sessions.authentication("sess-1")).thenReturn(auth);
        when(introspector.isValid("valid-token")).thenReturn(true);

        var interceptor = new WebSocketAuthChannelInterceptor(introspector, decoder, converter, membership, sessions);

        var msgAcc = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        msgAcc.setSessionId("sess-1");
        msgAcc.setSubscriptionId("sub-msg");
        msgAcc.setDestination("/user/queue/messages");
        msgAcc.setLeaveMutable(true);
        assertDoesNotThrow(() -> interceptor.preSend(MessageBuilder.createMessage(new byte[0], msgAcc.getMessageHeaders()), channel));
        verify(sessions).subscribe("sess-1", "sub-msg", "/user/queue/messages");
        verifyNoInteractions(membership);

        var badAcc = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        badAcc.setSessionId("sess-1");
        badAcc.setSubscriptionId("sub-bad");
        badAcc.setDestination("/topic/other");
        badAcc.setLeaveMutable(true);
        assertThrows(AccessDeniedException.class,
                () -> interceptor.preSend(MessageBuilder.createMessage(new byte[0], badAcc.getMessageHeaders()), channel));
    }

    @Test
    void publishesMessageToPersonalUserQueue() {
        var template = mock(SimpMessagingTemplate.class);
        var publisher = new RealtimePublisher(template);
        UUID userId = UUID.randomUUID();
        var dto = new MessageDto(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "hello", MessageType.TEXT, List.of(), Instant.now(), null, null, null);

        publisher.messageToUser(userId, dto);
        verify(template).convertAndSendToUser(userId.toString(), "/queue/messages", dto);
    }

    @Test
    void acceptsProviderReferenceTypeInInternalNotifications() throws Exception {
        var mapper = new ObjectMapper();
        var req = mapper.readValue("""
                {"type":"PROVIDER_APPLICATION_APPROVED","referenceType":"PROVIDER",
                 "referenceId":"12c71615-51b7-4025-b512-3c0ee4efd312"}
                """, InternalNotificationCreateReq.class);
        assertEquals("PROVIDER", mapper.valueToTree(req).get("referenceType").asText());
    }
}
