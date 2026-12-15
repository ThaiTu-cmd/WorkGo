package com.workgo.communication.service;
import com.workgo.communication.entity.PushToken;
import com.workgo.communication.exception.*;
import com.workgo.communication.repository.CommunicationTransactions;
import com.workgo.communication.utils.TokenUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.*;
import org.springframework.data.mongodb.core.query.*;
import org.springframework.stereotype.Service;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import static org.springframework.data.mongodb.core.query.Criteria.where;

@Service @RequiredArgsConstructor
public class PushTokenService {
 private final MongoTemplate mongo;
 private final CommunicationTransactions transactions;
 private final TokenUtils tokens;
 private final Clock clock;
 public record Receipt(String registrationId,Instant expiresAt){}
 public Receipt register(String installationKey,String deviceToken){
  String id=installation(installationKey);if(deviceToken==null||!deviceToken.matches("[A-Za-z0-9_:.-]{20,4096}"))throw new AppException(ErrorCode.INVALID_ATTACHMENT_METADATA);
  UUID user=tokens.getCurrentUserId(),session=tokens.getCurrentSessionId();
  try{return transactions.execute(()->{
   mongo.upsert(Query.query(where("_id").is(user.toString())),new Update().inc("version",1),"push_registration_locks");
   var old=mongo.findById(id,PushToken.class);
   if((old==null||!user.equals(old.getUserId()))&&mongo.count(Query.query(where("userId").is(user).and("expiresAt").gt(clock.instant())),PushToken.class)>=10)throw new AppException(ErrorCode.SEND_RATE_LIMITED);
   Instant expiry=clock.instant().plus(Duration.ofDays(30));
   mongo.findAndModify(Query.query(where("_id").is(id)),new Update().set("userId",user).set("sessionId",session).set("token",deviceToken).set("tokenHash",hash(deviceToken)).set("updatedAt",clock.instant()).set("expiresAt",expiry),FindAndModifyOptions.options().upsert(true).returnNew(true),PushToken.class);
   return new Receipt(id,expiry);
  });}catch(DuplicateKeyException e){throw new AppException(ErrorCode.IDEMPOTENCY_CONFLICT);}
 }
 public void revoke(String installationKey){
  mongo.remove(Query.query(where("_id").is(installation(installationKey)).and("userId").is(tokens.getCurrentUserId()).and("sessionId").is(tokens.getCurrentSessionId())),PushToken.class);
 }
 private static String installation(String key){if(key==null||!key.matches("[A-Za-z0-9_-]{43}"))throw new AppException(ErrorCode.INVALID_ATTACHMENT_METADATA);return hash(key);}
 private static String hash(String value){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));}catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}}
}
