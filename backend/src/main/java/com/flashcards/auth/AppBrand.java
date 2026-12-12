package com.flashcards.auth;

public final class AppBrand {

    public static final String HEADER = "X-App";
    public static final String ZIPDECK = "Zipdeck";
    public static final String ZIPCONVO = "ZipCONVO";

    private AppBrand() {
    }

    public static String fromHeader(String header) {
        if (header != null && "zipconvo".equalsIgnoreCase(header.trim())) {
            return ZIPCONVO;
        }
        return ZIPDECK;
    }
}
