package com.workgo.order.service.storage;

import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import lombok.AccessLevel;
import lombok.experimental.FieldDefaults;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.DigestInputStream;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Optional;

//chi dung cho dev/QA, moi truong that thay bang Cloudflare R2 adapter (D10)
@Component
@Primary
@ConditionalOnProperty(name = "app.storage.type", havingValue = "local", matchIfMissing = true)
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class LocalFileStorage implements FileStorage {

    Path root;

    public LocalFileStorage(@Value("${app.storage.local-dir:./.workgo-storage/order}") String localDir) {
        this.root = Path.of(localDir).toAbsolutePath().normalize();
    }

    @Override
    public void put(String key, byte[] content) {
        Path target = resolve(key);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, content, StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
        } catch (IOException e) {
            throw new AppException(ErrorCode.ORDER_FILE_STORAGE_ERROR);
        }
    }

    @Override
    public byte[] get(String key) {
        Path target = resolve(key);
        try {
            if (!Files.isRegularFile(target)) {
                throw new AppException(ErrorCode.ORDER_FILE_NOT_FOUND);
            }
            return Files.readAllBytes(target);
        } catch (IOException e) {
            throw new AppException(ErrorCode.ORDER_FILE_NOT_FOUND);
        }
    }

    @Override
    public Optional<StoredObjectMetadata> head(String key) {
        Path target = resolve(key);
        try {
            if (!Files.isRegularFile(target)) {
                return Optional.empty();
            }
            long size = Files.size(target);
            if (size <= 0) {
                return Optional.of(new StoredObjectMetadata(size, null));
            }
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new DigestInputStream(Files.newInputStream(target), md)) {
                byte[] buffer = new byte[8192];
                while (in.read(buffer) >= 0) {
                    // stream digest without allocating the entire file
                }
            }
            return Optional.of(new StoredObjectMetadata(size, HexFormat.of().formatHex(md.digest())));
        } catch (IOException | GeneralSecurityException | RuntimeException e) {
            throw new AppException(ErrorCode.ORDER_FILE_STORAGE_ERROR);
        }
    }

    @Override
    public boolean exists(String key) {
        try {
            Path target = resolve(key);
            return Files.isRegularFile(target) && Files.size(target) > 0;
        } catch (IOException | RuntimeException e) {
            return false;
        }
    }

    @Override
    public void delete(String key) {
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException | RuntimeException ignored) {
        }
    }

    private Path resolve(String key) {
        if (key == null || key.isBlank() || key.indexOf('\0') >= 0 || key.contains("..")) {
            throw new AppException(ErrorCode.ORDER_FILE_NOT_FOUND);
        }
        String clean = key.replace('\\', '/').replaceAll("^/+", "");
        if (clean.isBlank() || clean.contains("..")) {
            throw new AppException(ErrorCode.ORDER_FILE_NOT_FOUND);
        }
        Path target = root.resolve(clean).normalize();
        if (!target.startsWith(root) || target.equals(root)) {
            throw new AppException(ErrorCode.ORDER_FILE_NOT_FOUND);
        }
        return target;
    }
}
