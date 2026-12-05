package com.flashcards.auth;

import java.time.Instant;
import java.util.UUID;

import com.flashcards.user.DeckSort;
import com.flashcards.user.ListenSideFirst;
import com.flashcards.user.RestudyWait;
import com.flashcards.user.StudyOrder;
import com.flashcards.user.StudyScope;
import com.flashcards.user.Theme;
import com.flashcards.user.ZipconvoPair;

public record UserResponse(
        UUID id,
        String email,
        String displayName,
        Theme theme,
        String locale,
        DeckSort deckSort,
        StudyOrder studyOrder,
        StudyScope studyScope,
        RestudyWait restudyWait,
        boolean proLicensed,
        Instant proExpiresAt,
        boolean admin,
        boolean teacherMode,
        boolean emailVerified,
        boolean hasPassword,
        int listenPauseSeconds,
        ListenSideFirst listenSideFirst,
        boolean listenRepeat,
        boolean listenAnnounce,
        int listenSleepMinutes,
        double listenSpeechRate,
        boolean listenQuestionTwice,
        boolean listenAnswerTwice,
        boolean appleSignIn,
        ZipconvoPair zipconvoPair) {
}
