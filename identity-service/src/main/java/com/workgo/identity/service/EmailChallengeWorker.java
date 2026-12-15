package com.workgo.identity.service;
import com.workgo.identity.repository.EmailChallengeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.time.Clock;
@Component @RequiredArgsConstructor
public class EmailChallengeWorker {
 private final EmailChallengeService service;
 private final EmailChallengeRepository challenges;
 private final Clock clock;
 @Scheduled(fixedDelayString="${auth.email.poll-ms:10000}") public void send(){
  if(!service.available())return;
  for(var row:challenges.findTop20BySentAtIsNullAndDeliveryAttemptsLessThanAndExpiresAtAfterOrderByCreatedAtAsc(3,clock.instant()))service.deliver(row.getId());
 }
}
