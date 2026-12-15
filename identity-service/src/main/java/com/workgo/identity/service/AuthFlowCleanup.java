package com.workgo.identity.service;
import com.workgo.identity.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
@Component @RequiredArgsConstructor
public class AuthFlowCleanup {
 private final EmailChallengeRepository emails;
 private final GoogleLoginFlowRepository google;
 private final Clock clock;
 @Scheduled(fixedDelay=3600000) @Transactional public void sweep(){Instant before=clock.instant().minus(Duration.ofDays(1));emails.deleteExpired(before);google.deleteExpired(before);}
}
