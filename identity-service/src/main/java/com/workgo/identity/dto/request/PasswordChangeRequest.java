package com.workgo.identity.dto.request;

public record PasswordChangeRequest(String currentPassword, String newPassword) { }
