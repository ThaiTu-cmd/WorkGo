package com.workgo.identity.service;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.dto.response.ProfileMediaResponse;
import com.workgo.identity.entity.ProfileMedia;
import com.workgo.identity.enumeration.ProfileMediaContext;
import com.workgo.identity.repository.ProfileMediaRepository;
import com.workgo.identity.service.storage.FileStorage;
import com.workgo.identity.service.storage.FileTypeDetector;
import com.workgo.identity.util.AttributeUtil;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class ProfileMediaService {
    private static final int MAX_SIZE = 5 * 1024 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

    private final ProfileMediaRepository repository;
    private final FileStorage storage;
    private final FileTypeDetector detector;
    private final AttributeUtil users;

    public ProfileMediaService(ProfileMediaRepository repository, FileStorage storage,
                               FileTypeDetector detector, AttributeUtil users) {
        this.repository = repository;
        this.storage = storage;
        this.detector = detector;
        this.users = users;
    }

    public ProfileMediaResponse upload(MultipartFile file, ProfileMediaContext context) {
        if (file == null) throw new AppException(ErrorCode.FILE_REQUIRED);
        if (context == null || !detector.isSafeFilename(file.getOriginalFilename()))
            throw new AppException(ErrorCode.FILE_TYPE_NOT_ALLOWED);
        if (file.getSize() > MAX_SIZE) throw new AppException(ErrorCode.FILE_TOO_LARGE);
        byte[] bytes;
        try (var in = file.getInputStream()) {
            bytes = in.readNBytes(MAX_SIZE + 1);
        } catch (IOException ex) {
            throw new AppException(ErrorCode.FILE_STORAGE_ERROR);
        }
        if (bytes.length == 0) throw new AppException(ErrorCode.FILE_EMPTY);
        if (bytes.length > MAX_SIZE) throw new AppException(ErrorCode.FILE_TOO_LARGE);
        String mime = detector.detect(bytes);
        if (mime == null || !ALLOWED_TYPES.contains(mime)
                || !detector.isDeclaredMimeCompatible(file.getContentType(), mime))
            throw new AppException(ErrorCode.FILE_TYPE_NOT_ALLOWED);

        UUID mediaId = UUID.randomUUID();
        UUID ownerId = users.getCurrentUser().getUserId();
        String key = "profile-media/" + ownerId + "/" + mediaId;
        String digest = sha256(bytes);
        boolean written = false;
        try {
            storage.put(key, bytes, mime);
            written = true;
            byte[] stored = storage.get(key);
            if (stored == null || !digest.equals(sha256(stored)))
                throw new AppException(ErrorCode.FILE_STORAGE_ERROR);
            ProfileMedia media = repository.save(ProfileMedia.builder()
                    .mediaId(mediaId).ownerUserId(ownerId).context(context).storageKey(key)
                    .mimeType(mime).originalName(cleanName(file.getOriginalFilename()))
                    .sizeBytes(bytes.length).sha256(digest).build());
            return response(media);
        } catch (RuntimeException ex) {
            if (written) {
                try { storage.delete(key); } catch (RuntimeException cleanupFailure) { ex.addSuppressed(cleanupFailure); }
            }
            throw ex;
        }
    }

    public Content content(UUID mediaId) {
        ProfileMedia media = repository.findById(mediaId)
                .filter(item -> "READY".equals(item.getStatus()))
                .orElseThrow(() -> new AppException(ErrorCode.FILE_NOT_FOUND));
        byte[] bytes = storage.get(media.getStorageKey());
        if (bytes == null || !sha256(bytes).equals(media.getSha256()))
            throw new AppException(ErrorCode.FILE_STORAGE_ERROR);
        return new Content(bytes, media.getMimeType());
    }

    public void delete(UUID mediaId) {
        ProfileMedia media = repository.findById(mediaId)
                .orElseThrow(() -> new AppException(ErrorCode.FILE_NOT_FOUND));
        if (!media.getOwnerUserId().equals(users.getCurrentUser().getUserId()))
            throw new AppException(ErrorCode.UNAUTHORIZED);
        repository.delete(media);
        storage.delete(media.getStorageKey());
    }

    public record Content(byte[] bytes, String mimeType) {}

    private ProfileMediaResponse response(ProfileMedia media) {
        return new ProfileMediaResponse(media.getMediaId(), media.getContext(),
                "/api/v1/identity/profile-media/" + media.getMediaId() + "/content",
                media.getMimeType(), media.getOriginalName(), media.getSizeBytes(),
                media.getSha256(), media.getCreatedAt());
    }

    private static String cleanName(String name) {
        if (name == null || name.isBlank()) return "image";
        String base = name.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1).replaceAll("[\\r\\n\"]", "_");
        return base.length() > 200 ? base.substring(0, 200) : base;
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
