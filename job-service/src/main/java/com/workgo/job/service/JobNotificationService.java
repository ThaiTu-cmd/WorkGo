package com.workgo.job.service;

import com.workgo.job.repository.client.CommunicationClient;
import com.workgo.job.repository.client.IdentityClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Best-effort lifecycle notifications for jobs/applications/proposals.
 * Sends run after the surrounding transaction commits so recipients never
 * see events whose data then rolled back. Event ids are deterministic, so a
 * duplicated send is de-duplicated by communication-service's inbox.
 *
 * <p>Provider ids in job tables are provider PROFILE ids; the notification
 * service is keyed by user ids, so they are resolved through identity.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class JobNotificationService {

    private final CommunicationClient communication;
    private final IdentityClient identity;

    public void notifyUserAfterCommit(UUID recipientUserId, String type, String title, String content,
                                      String referenceType, UUID referenceId, String discriminator) {
        if (recipientUserId == null) return;
        UUID eventId = eventId(type, referenceId, recipientUserId, discriminator);
        Runnable send = () -> send(eventId, recipientUserId, type, title, content, referenceType, referenceId);
        runAfterCommit(send);
    }

    public void notifyProviderAfterCommit(UUID providerProfileId, String type, String title, String content,
                                          String referenceType, UUID referenceId, String discriminator) {
        if (providerProfileId == null) return;
        UUID eventId = eventId(type, referenceId, providerProfileId, discriminator);
        Runnable send = () -> {
            UUID userId = resolveProviderUserId(providerProfileId);
            if (userId == null) {
                log.warn("Skip {} notification for provider profile {}: userId unresolved", type, providerProfileId);
                return;
            }
            send(eventId, userId, type, title, content, referenceType, referenceId);
        };
        runAfterCommit(send);
    }

    private UUID resolveProviderUserId(UUID providerProfileId) {
        try {
            var profile = identity.getProviderProfile(providerProfileId);
            if (profile != null && providerProfileId.equals(profile.getProviderProfileId())) {
                return profile.getUserId();
            }
        } catch (RuntimeException ex) {
            log.warn("Resolve provider userId failed for profile {}", providerProfileId, ex);
        }
        return null;
    }

    private void send(UUID eventId, UUID recipientId, String type, String title, String content,
                      String referenceType, UUID referenceId) {
        try {
            communication.notify(new CommunicationClient.NotificationRequest(
                    eventId, recipientId, type, title, content, referenceType, referenceId));
        } catch (RuntimeException ex) {
            // Best-effort: the core job/application transaction already committed.
            log.warn("Failed to send {} notification {} to {}", type, eventId, recipientId, ex);
        }
    }

    private static UUID eventId(String type, UUID referenceId, UUID recipient, String discriminator) {
        String key = "JOB:" + type + ":" + referenceId + ":" + recipient + ":" + (discriminator == null ? "" : discriminator);
        return UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8));
    }

    private static void runAfterCommit(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }
}
