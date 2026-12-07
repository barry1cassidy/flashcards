package com.flashcards.studio;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record LanguageConversationRow(
        UUID id,
        String title,
        String scenario,
        String customPrompt,
        LanguageLevel level,
        String nativeLanguage,
        String targetLanguage,
        String yourRole,
        String theirRole,
        LanguageSceneStatus status,
        boolean usedLearned,
        boolean sample,
        String sampleSlug,
        int turnCount,
        Instant ratedAt,
        Instant createdAt,
        Instant updatedAt,
        UUID deckId) {

    LanguageConversationResponse toResponse() {
        return new LanguageConversationResponse(
                id,
                title,
                scenario,
                customPrompt,
                level.name(),
                nativeLanguage,
                targetLanguage,
                yourRole,
                theirRole,
                status.name(),
                usedLearned,
                sample,
                sampleSlug,
                turnCount,
                List.of(),
                ratedAt,
                createdAt,
                updatedAt,
                deckId);
    }
}
