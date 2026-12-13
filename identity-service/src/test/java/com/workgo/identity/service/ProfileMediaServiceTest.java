package com.workgo.identity.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.entity.ProfileMedia;
import com.workgo.identity.entity.User;
import com.workgo.identity.enumeration.ProfileMediaContext;
import com.workgo.identity.repository.ProfileMediaRepository;
import com.workgo.identity.service.storage.FileStorage;
import com.workgo.identity.service.storage.FileTypeDetector;
import com.workgo.identity.util.AttributeUtil;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class ProfileMediaServiceTest {
    private final ProfileMediaRepository repository = mock(ProfileMediaRepository.class);
    private final FileStorage storage = mock(FileStorage.class);
    private final AttributeUtil users = mock(AttributeUtil.class);
    private final ProfileMediaService service = new ProfileMediaService(repository, storage, new FileTypeDetector(), users);
    private final UUID ownerId = UUID.randomUUID();
    private final byte[] png = new byte[]{(byte) 137, 80, 78, 71, 13, 10, 26, 10, 1};

    @BeforeEach
    void owner() {
        when(users.getCurrentUser()).thenReturn(User.builder().userId(ownerId).build());
        when(repository.save(any(ProfileMedia.class))).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void uploadPersistsMetadataAndPublicContentSurvivesReload() {
        when(storage.get(anyString())).thenReturn(png);
        var response = service.upload(new MockMultipartFile("file", "avatar.png", "image/png", png),
                ProfileMediaContext.USER_AVATAR);
        assertEquals("/api/v1/identity/profile-media/" + response.mediaId() + "/content", response.url());
        var saved = org.mockito.ArgumentCaptor.forClass(ProfileMedia.class);
        verify(repository).save(saved.capture());
        assertEquals(ownerId, saved.getValue().getOwnerUserId());
        assertEquals(64, saved.getValue().getSha256().length());
        when(repository.findById(response.mediaId())).thenReturn(Optional.of(saved.getValue()));
        when(storage.get(saved.getValue().getStorageKey())).thenReturn(png);
        assertArrayEquals(png, service.content(response.mediaId()).bytes());
    }

    @Test
    void rejectsSpoofedAndOversizedFilesAndOtherOwnersDelete() {
        assertThrows(AppException.class, () -> service.upload(
                new MockMultipartFile("file", "fake.png", "image/png", "not png".getBytes()),
                ProfileMediaContext.USER_AVATAR));
        assertThrows(AppException.class, () -> service.upload(
                new MockMultipartFile("file", "large.png", "image/png", new byte[5 * 1024 * 1024 + 1]),
                ProfileMediaContext.USER_AVATAR));
        verifyNoInteractions(storage);
        UUID mediaId = UUID.randomUUID();
        when(repository.findById(mediaId)).thenReturn(Optional.of(ProfileMedia.builder()
                .mediaId(mediaId).ownerUserId(UUID.randomUUID()).storageKey("profile-media/other").build()));
        assertThrows(AppException.class, () -> service.delete(mediaId));
        verify(repository, never()).delete(any());
    }
}
