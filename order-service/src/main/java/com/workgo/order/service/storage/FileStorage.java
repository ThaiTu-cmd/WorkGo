package com.workgo.order.service.storage;

import java.util.Optional;

public interface FileStorage {

    record StoredObjectMetadata(long contentLength, String sha256Hex) {}

    void put(String key, byte[] content);

    default void put(String key, byte[] content, String mime) { put(key, content); }

    byte[] get(String key);

    default Optional<String> publicUrl(String key) {
        return Optional.empty();
    }

    default Optional<StoredObjectMetadata> head(String key) {
        if (!exists(key)) {
            return Optional.empty();
        }
        return Optional.of(new StoredObjectMetadata(-1L, null));
    }

    default boolean exists(String key) {
        try {
            byte[] content = get(key);
            return content != null && content.length > 0;
        } catch (RuntimeException ex) {
            return false;
        }
    }

    default void delete(String key) {
    }
}
