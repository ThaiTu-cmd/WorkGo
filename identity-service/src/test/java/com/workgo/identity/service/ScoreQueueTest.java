package com.workgo.identity.service;

import com.workgo.identity.entity.*;
import com.workgo.identity.enumeration.UserStatus;
import com.workgo.identity.repository.*;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import java.time.Instant;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest(properties={"spring.datasource.url=${WORKGO_REGRESSION_DB}", "spring.datasource.username=postgres",
        "spring.datasource.password=only-test-e0dd","spring.jpa.hibernate.ddl-auto=create-drop"})
@EnabledIfEnvironmentVariable(named="WORKGO_REGRESSION_DB",matches="jdbc:postgresql://127[.]0[.]0[.]1:55886/review")
@AutoConfigureTestDatabase(replace=AutoConfigureTestDatabase.Replace.NONE)
class ScoreQueueTest {
    @Autowired EntityManager em;
    @Autowired ProviderReputationSnapshotRepository reputation;
    @Autowired ProviderScoreReviewRepository reviews;

    @Test void pendingDecisionSurvivesNewerProjectionUntilConfirmed() {
        var user = User.builder().status(UserStatus.ACTIVE).build();
        em.persist(user);
        var profile = ProviderProfile.builder().user(user).build();
        em.persist(profile);
        var id = profile.getProviderProfileId();
        var score = new ProviderReputationSnapshot(id);
        score.setLowScoreSince(Instant.now());
        score.setSourceVersion(4);
        score.setScore(5);
        em.persist(score);
        var row = reviews.saveAndFlush(new ProviderScoreReview(UUID.randomUUID(), id, user.getUserId(),
                UUID.randomUUID(), 1, 3, "RECOVERY_PENDING", "review", "ref", null));
        assertEquals(1, reputation.countPendingScoreReviews());
        var pending = reputation.pendingScoreReviews().getFirst();
        assertEquals(3, pending.getSourceVersion());
        assertEquals(1, pending.getScore());
        assertEquals(0, pending.getUsed());
        assertNotNull(pending.getLowScoreSince());
        assertTrue(pending.getRecovering());
        assertEquals(1, reviews.completeRecovery(row.getId()));
        assertEquals(0, reviews.completeRecovery(row.getId()));
        assertEquals("RECOVERY_APPROVED", reviews.findById(row.getId()).orElseThrow().getOutcome());
        assertTrue(reputation.pendingScoreReviews().isEmpty());
    }
}
