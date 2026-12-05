package com.flashcards.auth;

import com.flashcards.user.DeckSort;
import com.flashcards.user.ListenSideFirst;
import com.flashcards.user.RestudyWait;
import com.flashcards.user.StudyOrder;
import com.flashcards.user.StudyScope;
import com.flashcards.user.Theme;
import com.flashcards.user.UserLocale;
import com.flashcards.user.ZipconvoPair;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateMeRequest(
        Theme theme,
        @Pattern(regexp = UserLocale.CODE_PATTERN, message = "Unsupported locale") String locale,
        DeckSort deckSort,
        StudyOrder studyOrder,
        StudyScope studyScope,
        RestudyWait restudyWait,
        Boolean teacherMode,
        @Size(max = 100) String displayName,
        Integer listenPauseSeconds,
        ListenSideFirst listenSideFirst,
        Boolean listenRepeat,
        Boolean listenAnnounce,
        Integer listenSleepMinutes,
        Double listenSpeechRate,
        Boolean listenQuestionTwice,
        Boolean listenAnswerTwice,
        ZipconvoPair zipconvoPair) {
}
