package com.workgo.order.utils;

import java.util.regex.Pattern;

/** Link ban giao ngoai (Drive/GitHub/...): http(s):// + host khong khoang trang, toi da 2048 ky tu. */
public final class DeliveryUrlValidator {

    private static final Pattern URL_PATTERN = Pattern.compile("^https?://[^\\s/?#]\\S*$", Pattern.CASE_INSENSITIVE);

    private DeliveryUrlValidator() {
    }

    public static boolean isValid(String url) {
        return url != null && url.length() <= 2048 && URL_PATTERN.matcher(url).matches();
    }
}
