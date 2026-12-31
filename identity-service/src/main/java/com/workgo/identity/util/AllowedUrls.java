package com.workgo.identity.util;

// https, hoac http chi voi dung host localhost (may dev).
public final class AllowedUrls {
    private static final String LOCALHOST = "http://localhost(:[0-9]{1,5})?";

    private AllowedUrls() {
    }

    public static boolean webOrigin(String url) {
        return url != null && (url.matches("https://[^/?#]+") || url.matches(LOCALHOST));
    }

    public static boolean redirectUri(String url) {
        return url != null && (url.startsWith("https://") || url.matches(LOCALHOST + "([/?].*)?"));
    }
}
