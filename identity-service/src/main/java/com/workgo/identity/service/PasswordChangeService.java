package com.workgo.identity.service;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.repository.RefreshSessionRepository;
import com.workgo.identity.repository.UserRepository;
import com.workgo.identity.util.AttributeUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;

@Service
@RequiredArgsConstructor
public class PasswordChangeService {
    private final AttributeUtil current;
    private final UserRepository users;
    private final RefreshSessionRepository sessions;
    private final PasswordEncoder passwords;

    @Transactional
    public void change(String currentPassword, String newPassword) {
        if (currentPassword == null || currentPassword.isBlank()) throw new AppException(ErrorCode.WRONG_PASSWORD);
        PasswordPolicy.validate(newPassword);
        var actorId = current.getCurrentUser().getUserId();
        var user = users.lockActiveById(actorId).orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATED));
        if (currentPassword.getBytes(java.nio.charset.StandardCharsets.UTF_8).length>72 || !passwords.matches(currentPassword, user.getPassword())) throw new AppException(ErrorCode.WRONG_PASSWORD);
        if (Objects.equals(currentPassword, newPassword)) throw new AppException(ErrorCode.PASSWORD_INVALID);
        user.setPassword(passwords.encode(newPassword));
        user.setAuthorizationVersion(user.getAuthorizationVersion() + 1);
        users.saveAndFlush(user);
        sessions.revokeAllForUser(actorId);
    }
}
