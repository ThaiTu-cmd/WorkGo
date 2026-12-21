package com.workgo.identity.service;

import com.workgo.identity.entity.SecuritySupportRequest;
import com.workgo.identity.entity.User;
import com.workgo.identity.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.Optional;
import static org.mockito.Mockito.*;

class SupportOutboundNotifierTest {
    @Test void unverifiedContactDoesNotGetInboxMessageAndSmtpWaitsForCommit() {
        var users = mock(UserRepository.class);
        var outbox = mock(NotificationOutbox.class);
        var sender = mock(JavaMailSender.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        var notifier = new SupportOutboundNotifier(users, outbox, provider);
        ReflectionTestUtils.setField(notifier, "emailEnabled", true);
        var request = new SecuritySupportRequest();
        request.setContact("mail@example.com");
        when(users.findByIdentifierIgnoreCase(request.getContact()))
                .thenReturn(Optional.of(User.builder().email(request.getContact()).build()));
        TransactionSynchronizationManager.initSynchronization();
        try {
            notifier.dispatch(request, "RESOLVE", "Resolution details");
            verifyNoInteractions(outbox, sender);
            TransactionSynchronizationManager.getSynchronizations().forEach(sync -> sync.afterCommit());
            verify(sender).send(any(SimpleMailMessage.class));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }
}
