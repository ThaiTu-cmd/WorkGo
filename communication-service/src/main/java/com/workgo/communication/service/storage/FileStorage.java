package com.workgo.communication.service.storage;

import java.util.Optional;

public interface FileStorage {

    void put(String key, byte[] content);

    default void put(String key, byte[] content, String mime) { put(key, content); }

    byte[] get(String key);

    default Optional<String> publicUrl(String key) {
        return Optional.empty();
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
