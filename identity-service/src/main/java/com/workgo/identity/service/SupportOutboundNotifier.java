package com.workgo.identity.service;

import com.workgo.identity.entity.SecuritySupportRequest;
import com.workgo.identity.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Slf4j
@Component
@RequiredArgsConstructor
public class SupportOutboundNotifier {

    private final UserRepository users;
    private final NotificationOutbox notificationOutbox;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    @Value("${auth.email.enabled:false}")
    private boolean emailEnabled;

    @Value("${auth.email.from:}")
    private String emailFrom;

    public void dispatch(SecuritySupportRequest supportCase, String action, String message) {
        if (supportCase == null || supportCase.getContact() == null || supportCase.getContact().isBlank()) {
            return;
        }
        String contact = supportCase.getContact().strip();
        String subject = switch (action) {
            case "REQUEST_INFO" -> "WorkGo Support: Additional information requested";
            case "RESOLVE" -> "WorkGo Support: Your request has been resolved";
            case "REJECT" -> "WorkGo Support: Update on your request";
            default -> "WorkGo Support update";
        };

        // Public contact details are not proof of account ownership. Never copy case text into the inbox.
        users.findByIdentifierIgnoreCase(contact)
                .filter(user -> user.getEmailVerifiedAt() != null && contact.equalsIgnoreCase(user.getEmail()))
                .ifPresent(user -> notificationOutbox.enqueue(
                        user.getUserId(), "SECURITY_SUPPORT_" + action, "SECURITY_SUPPORT",
                        supportCase.getId(), subject, "Check your email for a security support update."));

        if (!emailEnabled) return;
        var caseId = supportCase.getId();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() {
                    sendEmail(caseId, contact, subject, message);
                }
            });
        } else {
            sendEmail(caseId, contact, subject, message);
        }
    }

    private void sendEmail(java.util.UUID caseId, String contact, String subject, String message) {
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (sender != null) {
            try {
                SimpleMailMessage mail = new SimpleMailMessage();
                if (emailFrom != null && !emailFrom.isBlank()) {
                    mail.setFrom(emailFrom);
                }
                mail.setTo(contact);
                mail.setSubject(subject);
                mail.setText(message);
                sender.send(mail);
            } catch (RuntimeException ex) {
                log.warn("Failed to send support email for caseId={}", caseId, ex);
            }
        }
    }
}
