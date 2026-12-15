package com.workgo.identity.service;

import com.workgo.identity.entity.User;
import com.workgo.identity.repository.UserRepository;
import org.junit.jupiter.api.Test;
import java.util.Optional;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PostingEligibilityServiceTest {
    private final UUID id = UUID.randomUUID();
    private final UserRepository users = mock(UserRepository.class);
    private final PostingEligibilityService service = new PostingEligibilityService(users);

    @Test void missingPersonalInformationDoesNotUnlockPosting() {
        when(users.findById(id)).thenReturn(Optional.of(User.builder().userId(id).build()));
        var result = service.personal(id);
        assertFalse(result.profileComplete());
        assertEquals(java.util.List.of("FULL_NAME", "PHONE"), result.missingFields());
    }

    @Test void validNameAndPhoneUnlockPostingWithoutRequiringAvatarOrAddress() {
        when(users.findById(id)).thenReturn(Optional.of(User.builder().userId(id)
                .firstName("Nguyễn").lastName("Văn A").phone("0912345678").build()));
        assertTrue(service.personal(id).profileComplete());
        assertTrue(service.personal(id).missingFields().isEmpty());
    }

    @Test void whitespaceNameAndMalformedPhoneRemainIncomplete() {
        when(users.findById(id)).thenReturn(Optional.of(User.builder().userId(id)
                .firstName(" ").lastName("<b></b>").phone("09123").build()));
        assertEquals(2, service.personal(id).missingFields().size());
    }
}
