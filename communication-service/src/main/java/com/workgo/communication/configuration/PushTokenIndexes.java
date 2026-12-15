package com.workgo.communication.configuration;
import com.workgo.communication.entity.PushToken;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.stereotype.Component;
import lombok.RequiredArgsConstructor;
import java.time.Duration;
@Component @RequiredArgsConstructor
public class PushTokenIndexes implements ApplicationRunner {
 private final MongoTemplate mongo;
 public void run(ApplicationArguments args){
  if(!mongo.collectionExists("push_registration_locks"))mongo.createCollection("push_registration_locks");
  var indexes=mongo.indexOps(PushToken.class);
  indexes.ensureIndex(new Index().on("tokenHash",Sort.Direction.ASC).unique().named("uq_push_token"));
  indexes.ensureIndex(new Index().on("userId",Sort.Direction.ASC).on("expiresAt",Sort.Direction.ASC).named("idx_push_user"));
  indexes.ensureIndex(new Index().on("expiresAt",Sort.Direction.ASC).expire(Duration.ZERO).named("ttl_push_token"));
 }
}
