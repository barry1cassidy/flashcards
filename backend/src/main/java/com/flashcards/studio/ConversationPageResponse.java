package com.flashcards.studio;

import java.util.List;

public record ConversationPageResponse(
        List<LanguageConversationResponse> items,
        String nextCursor,
        long practicing,
        long learned,
        long pairTotal) {
}
