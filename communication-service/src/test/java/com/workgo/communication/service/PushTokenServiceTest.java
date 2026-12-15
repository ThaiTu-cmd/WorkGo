package com.workgo.communication.service;
import com.workgo.communication.entity.PushToken;
import com.workgo.communication.exception.AppException;
import com.workgo.communication.repository.CommunicationTransactions;
import com.workgo.communication.utils.TokenUtils;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.data.mongodb.core.*;
import org.springframework.data.mongodb.core.query.*;
import java.time.*;
import java.util.*;
import java.util.function.Supplier;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class PushTokenServiceTest {
 MongoTemplate mongo=mock(MongoTemplate.class);CommunicationTransactions tx=mock(CommunicationTransactions.class);TokenUtils tokens=mock(TokenUtils.class);PushTokenService service;
 UUID user=UUID.randomUUID(),session=UUID.randomUUID();String key="a".repeat(43),device="firebase_token:"+"b".repeat(100);Instant now=Instant.parse("2026-12-14T00:00:00Z");
 @BeforeEach void setup(){service=new PushTokenService(mongo,tx,tokens,Clock.fixed(now,ZoneOffset.UTC));when(tokens.getCurrentUserId()).thenReturn(user);when(tokens.getCurrentSessionId()).thenReturn(session);when(tx.execute(any())).thenAnswer(i->((Supplier<?>)i.getArgument(0)).get());}
 @Test void registerBindsInstallationToCurrentUserSessionAndExpiry(){var receipt=service.register(key,device);assertEquals(64,receipt.registrationId().length());assertEquals(now.plus(Duration.ofDays(30)),receipt.expiresAt());var update=ArgumentCaptor.forClass(Update.class);verify(mongo).findAndModify(any(Query.class),update.capture(),any(FindAndModifyOptions.class),eq(PushToken.class));var fields=update.getValue().getUpdateObject().get("$set",org.bson.Document.class);assertEquals(user,fields.get("userId"));assertEquals(session,fields.get("sessionId"));assertNotEquals(device,fields.get("tokenHash"));assertFalse(receipt.toString().contains(device));}
 @Test void revokeCannotDeleteNextAccountsRegistration(){service.revoke(key);var query=ArgumentCaptor.forClass(Query.class);verify(mongo).remove(query.capture(),eq(PushToken.class));assertEquals(user,query.getValue().getQueryObject().get("userId"));assertEquals(session,query.getValue().getQueryObject().get("sessionId"));assertNotEquals(key,query.getValue().getQueryObject().get("_id"));}
 @Test void invalidTokensAndDeviceLimitFailBeforeWrite(){assertThrows(AppException.class,()->service.register("weak",device));verifyNoInteractions(mongo);when(mongo.count(any(Query.class),eq(PushToken.class))).thenReturn(10L);assertThrows(AppException.class,()->service.register(key,device));verify(mongo,never()).findAndModify(any(Query.class),any(Update.class),any(FindAndModifyOptions.class),eq(PushToken.class));}
}
