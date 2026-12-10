package com.workgo.identity.service;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PostingEligibilityService {
    private final UserRepository users;
    public record PersonalEligibility(UUID userId, boolean profileComplete, List<String> missingFields) {}

    @Transactional(readOnly = true)
    public PersonalEligibility personal(UUID userId) {
        var user = users.findById(userId).orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        var missing = new ArrayList<String>();
        String name = ((user.getFirstName() == null ? "" : user.getFirstName()) + " "
                + (user.getLastName() == null ? "" : user.getLastName())).replaceAll("<[^>]*>", "").strip();
        if (name.length() < 2) missing.add("FULL_NAME");
        if (user.getPhone() == null || !user.getPhone().matches("0[0-9]{9}")) missing.add("PHONE");
        return new PersonalEligibility(userId, missing.isEmpty(), List.copyOf(missing));
    }
}
