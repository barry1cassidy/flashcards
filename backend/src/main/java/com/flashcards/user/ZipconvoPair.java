package com.flashcards.user;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ZipconvoPair(
        String nativeLanguage,
        String targetLanguage,
        Map<String, String> levels,
        Map<String, Boolean> starterOpen,
        Map<String, Boolean> pinyin,
        Boolean showAllLevels) {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern LANGUAGE = Pattern.compile("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}");
    private static final Set<String> LEVELS = Set.of("A1", "A2", "B1", "B2", "C1");
    private static final int MAX_PAIRS = 40;

    public static ZipconvoPair clean(ZipconvoPair pair) {
        if (pair == null || !isLanguage(pair.nativeLanguage) || !isLanguage(pair.targetLanguage)
                || pair.nativeLanguage.equals(pair.targetLanguage)) {
            return null;
        }
        Map<String, String> levels = new LinkedHashMap<>();
        if (pair.levels != null) {
            pair.levels.forEach((key, level) -> {
                if (levels.size() < MAX_PAIRS && isPairKey(key) && LEVELS.contains(level)) {
                    levels.put(key, level);
                }
            });
        }
        return new ZipconvoPair(
                pair.nativeLanguage,
                pair.targetLanguage,
                levels,
                cleanFlags(pair.starterOpen),
                cleanFlags(pair.pinyin),
                Boolean.TRUE.equals(pair.showAllLevels));
    }

    public static ZipconvoPair read(String stored) {
        if (stored == null || stored.isBlank()) {
            return null;
        }
        try {
            return clean(JSON.readValue(stored, ZipconvoPair.class));
        } catch (Exception ex) {
            return null;
        }
    }

    public String write() {
        try {
            return JSON.writeValueAsString(this);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static Map<String, Boolean> cleanFlags(Map<String, Boolean> flags) {
        Map<String, Boolean> clean = new LinkedHashMap<>();
        if (flags != null) {
            flags.forEach((key, value) -> {
                if (clean.size() < MAX_PAIRS && isPairKey(key) && value != null) {
                    clean.put(key, value);
                }
            });
        }
        return clean;
    }

    private static boolean isPairKey(String key) {
        if (key == null) {
            return false;
        }
        String[] parts = key.split("::", -1);
        return parts.length == 2 && isLanguage(parts[0]) && isLanguage(parts[1]);
    }

    private static boolean isLanguage(String code) {
        return code != null && LANGUAGE.matcher(code).matches();
    }
}
