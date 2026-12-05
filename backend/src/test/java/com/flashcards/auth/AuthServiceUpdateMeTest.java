package com.flashcards.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.flashcards.analytics.ProductAnalytics;
import com.flashcards.common.ApiException;
import com.flashcards.security.JwtService;
import com.flashcards.user.ListenSideFirst;
import com.flashcards.user.User;
import com.flashcards.user.UserRepository;
import com.flashcards.user.ZipconvoPair;

@ExtendWith(MockitoExtension.class)
class AuthServiceUpdateMeTest {

    private static final UUID USER_ID = UUID.fromString("00000000-0000-0000-0000-000000000021");

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private JwtService jwtService;
    @Mock
    private GoogleTokenService googleTokenService;
    @Mock
    private AppleTokenService appleTokenService;
    @Mock
    private EmailVerificationService emailVerificationService;
    @Mock
    private RefreshTokenService refreshTokenService;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository,
                passwordEncoder,
                jwtService,
                googleTokenService,
                appleTokenService,
                emailVerificationService,
                refreshTokenService,
                ProductAnalytics.disabled());
    }

    @Test
    void letsAnyUserEnableTeacherMode() {
        User user = new User();
        user.setId(USER_ID);
        user.setEmail("student@example.com");
        user.setDisplayName("Student");
        user.setAdmin(false);
        user.setTeacherMode(false);
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        UserResponse response = authService.updateMe(
                USER_ID,
                new UpdateMeRequest(null, null, null, null, null, null, true, null, null, null, null, null, null, null, null, null, null));

        assertTrue(user.isTeacherMode());
        assertTrue(response.teacherMode());
    }

    @Test
    void savesListenDefaults() {
        User user = listener();
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        UserResponse response = authService.updateMe(
                USER_ID,
                new UpdateMeRequest(null, null, null, null, null, null, null, null, 12, ListenSideFirst.BACK, true, false, 30, 1.25, true, true, null));

        assertEquals(12, user.getListenPauseSeconds());
        assertEquals(ListenSideFirst.BACK, user.getListenSideFirst());
        assertTrue(user.isListenRepeat());
        assertFalse(user.isListenAnnounce());
        assertEquals(30, user.getListenSleepMinutes());
        assertEquals(1.25, user.getListenSpeechRate(), 1e-6);
        assertTrue(user.isListenQuestionTwice());
        assertTrue(user.isListenAnswerTwice());
        assertEquals(12, response.listenPauseSeconds());
        assertEquals(30, response.listenSleepMinutes());
        assertEquals(1.25, response.listenSpeechRate(), 1e-6);
        assertTrue(response.listenQuestionTwice());
        assertTrue(response.listenAnswerTwice());
    }

    @Test
    void rejectsASleepTimerOutsideTheChoices() {
        User user = listener();
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        assertThrows(ApiException.class, () -> authService.updateMe(
                USER_ID,
                new UpdateMeRequest(null, null, null, null, null, null, null, null, 4, null, null, null, 20, null, null, null, null)));
        assertEquals(0, user.getListenSleepMinutes());
    }

    @Test
    void rejectsASpeechRateOutsideTheRange() {
        User user = listener();
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        assertThrows(ApiException.class, () -> authService.updateMe(
                USER_ID,
                new UpdateMeRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, 1.5, null, null, null)));
        assertEquals(1.0, user.getListenSpeechRate(), 1e-6);
    }

    @Test
    void savesTheZipconvoPairAndDropsBadLevels() {
        User user = listener();
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));
        ZipconvoPair pair = new ZipconvoPair(
                "en-US",
                "zh-CN",
                Map.of("en-US::zh-CN", "A1", "en-US::es-ES", "Z9"),
                Map.of("en-US::zh-CN", true),
                null,
                null);

        UserResponse response = authService.updateMe(USER_ID, pairRequest(pair));

        assertEquals("zh-CN", response.zipconvoPair().targetLanguage());
        assertEquals(Map.of("en-US::zh-CN", "A1"), response.zipconvoPair().levels());
        assertEquals(Map.of("en-US::zh-CN", true), response.zipconvoPair().starterOpen());
        assertFalse(response.zipconvoPair().showAllLevels());
        assertEquals("A1", ZipconvoPair.read(user.getZipconvoPair()).levels().get("en-US::zh-CN"));
    }

    @Test
    void rejectsAZipconvoPairWithTheSameLanguageTwice() {
        User user = listener();
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        assertThrows(ApiException.class, () -> authService.updateMe(
                USER_ID, pairRequest(new ZipconvoPair("en-US", "en-US", null, null, null, null))));
        assertNull(user.getZipconvoPair());
    }

    private static UpdateMeRequest pairRequest(ZipconvoPair pair) {
        return new UpdateMeRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, pair);
    }

    private static User listener() {
        User user = new User();
        user.setId(USER_ID);
        user.setEmail("student@example.com");
        user.setDisplayName("Student");
        return user;
    }
}
