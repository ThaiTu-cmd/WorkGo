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

        // 1. Durable in-app notification via outbox when a trusted active account matches the contact email.
        users.findByIdentifierIgnoreCase(contact).ifPresent(user ->
                notificationOutbox.enqueue(
                        user.getUserId(),
                        "SECURITY_SUPPORT_" + action,
                        "SECURITY_SUPPORT",
                        supportCase.getId(),
                        subject,
                        message
                ));

        // 2. Email delivery to contact address when SMTP mail is enabled.
        JavaMailSender sender = emailEnabled ? mailSenderProvider.getIfAvailable() : null;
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
                log.warn("Failed to send support email for caseId={}", supportCase.getId(), ex);
            }
        }
    }
}
