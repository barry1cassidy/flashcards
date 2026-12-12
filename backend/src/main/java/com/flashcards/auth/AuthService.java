package com.flashcards.auth;

import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.flashcards.analytics.ProductAnalytics;
import com.flashcards.billing.ProAccess;
import com.flashcards.common.ApiException;
import com.flashcards.security.JwtService;
import com.flashcards.security.UserPrincipal;
import com.flashcards.user.DeckSort;
import com.flashcards.user.ListenSideFirst;
import com.flashcards.user.RestudyWait;
import com.flashcards.user.StudyOrder;
import com.flashcards.user.StudyScope;
import com.flashcards.user.Theme;
import com.flashcards.user.User;
import com.flashcards.user.UserLocale;
import com.flashcards.user.UserRepository;
import com.flashcards.user.ZipconvoPair;

@Service
public class AuthService {

    private static final Set<Integer> LISTEN_SLEEP_MINUTES = Set.of(0, 5, 10, 15, 30, 45, 60);
    private static final double[] LISTEN_SPEECH_RATES = {0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.25};

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final GoogleTokenService googleTokenService;
    private final AppleTokenService appleTokenService;
    private final EmailVerificationService emailVerificationService;
    private final RefreshTokenService refreshTokenService;
    private final ProductAnalytics analytics;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            GoogleTokenService googleTokenService,
            AppleTokenService appleTokenService,
            EmailVerificationService emailVerificationService,
            RefreshTokenService refreshTokenService,
            ProductAnalytics analytics) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.googleTokenService = googleTokenService;
        this.appleTokenService = appleTokenService;
        this.emailVerificationService = emailVerificationService;
        this.refreshTokenService = refreshTokenService;
        this.analytics = analytics;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        return register(request, false);
    }

    @Transactional
    public AuthResponse register(RegisterRequest request, boolean nativeClient) {
        return register(request, nativeClient, AppBrand.ZIPDECK);
    }

    @Transactional
    public AuthResponse register(RegisterRequest request, boolean nativeClient, String brand) {
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with that email already exists");
        }
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setDisplayName(request.displayName().trim());
        user.setTheme(Theme.DARK);
        user.setLocale(UserLocale.fromCode(request.locale()));
        user.setDeckSort(DeckSort.NEWEST);
        user.setStudyOrder(StudyOrder.POSITION);
        user.setStudyScope(StudyScope.DUE_ONLY);
        user.setRestudyWait(RestudyWait.ONE_DAY);
        user.setEmailVerified(false);
        userRepository.save(user);
        emailVerificationService.issueAndSend(user, brand);
        analytics.accountCreated(user.getId(), "email");
        return toAuthResponse(user, true, nativeClient);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        return login(request, false);
    }

    @Transactional
    public AuthResponse login(LoginRequest request, boolean nativeClient) {
        String email = request.email().trim().toLowerCase();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));
        String hash = user.getPasswordHash();
        if (hash == null || hash.isBlank()) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    appleOnly(user) ? "This account uses Sign in with Apple" : "This account uses Google sign-in");
        }
        if (!passwordEncoder.matches(request.password(), hash)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }
        return toAuthResponse(user, false, nativeClient);
    }

    @Transactional
    public AuthResponse loginWithGoogle(GoogleLoginRequest request) {
        return loginWithGoogle(request, false);
    }

    @Transactional
    public AuthResponse loginWithGoogle(GoogleLoginRequest request, boolean nativeClient) {
        GoogleTokenService.GoogleProfile profile = googleTokenService.verify(request.idToken());
        String email = profile.email().trim().toLowerCase();
        User user = userRepository.findByGoogleSub(profile.subject())
                .orElseGet(() -> userRepository.findByEmail(email).orElse(null));
        boolean created = user == null;
        if (user == null) {
            user = new User();
            user.setEmail(email);
            user.setDisplayName(displayNameFrom(profile, email));
            user.setTheme(Theme.DARK);
            user.setLocale(UserLocale.fromCode(request.locale()));
            user.setDeckSort(DeckSort.NEWEST);
            user.setStudyOrder(StudyOrder.POSITION);
            user.setStudyScope(StudyScope.DUE_ONLY);
            user.setRestudyWait(RestudyWait.ONE_DAY);
        } else if (user.getGoogleSub() != null && !user.getGoogleSub().equals(profile.subject())) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with that email already exists");
        } else if (!email.equals(user.getEmail()) && userRepository.existsByEmail(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with that email already exists");
        } else {
            user.setEmail(email);
        }
        user.setGoogleSub(profile.subject());
        user.setEmailVerified(true);
        userRepository.save(user);
        if (created) {
            analytics.accountCreated(user.getId(), "google");
        }
        return toAuthResponse(user, created, nativeClient);
    }

    @Transactional
    public AuthResponse loginWithApple(AppleLoginRequest request) {
        return loginWithApple(request, false);
    }

    @Transactional
    public AuthResponse loginWithApple(AppleLoginRequest request, boolean nativeClient) {
        AppleTokenService.AppleProfile profile = appleTokenService.verify(request.identityToken(), request.nonce());
        User user = userRepository.findByAppleSub(profile.subject()).orElse(null);
        String email = profile.email() == null ? null : profile.email().trim().toLowerCase();
        if (user == null && email != null && !email.isEmpty()) {
            user = userRepository.findByEmail(email).orElse(null);
        }
        boolean created = user == null;
        if (user == null) {
            if (email == null || email.isEmpty()) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid Apple sign-in");
            }
            user = new User();
            user.setEmail(email);
            user.setDisplayName(displayNameFromApple(request.fullName(), email));
            user.setTheme(Theme.DARK);
            user.setLocale(UserLocale.fromCode(request.locale()));
            user.setDeckSort(DeckSort.NEWEST);
            user.setStudyOrder(StudyOrder.POSITION);
            user.setStudyScope(StudyScope.DUE_ONLY);
            user.setRestudyWait(RestudyWait.ONE_DAY);
        } else if (user.getAppleSub() != null && !user.getAppleSub().equals(profile.subject())) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with that email already exists");
        } else if (email != null && !email.isEmpty() && !email.equals(user.getEmail())
                && userRepository.existsByEmail(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with that email already exists");
        } else if (email != null && !email.isEmpty()) {
            user.setEmail(email);
        }
        if (user.getDisplayName() == null || user.getDisplayName().isBlank()) {
            user.setDisplayName(displayNameFromApple(request.fullName(), user.getEmail()));
        }
        user.setAppleSub(profile.subject());
        user.setEmailVerified(true);
        userRepository.save(user);
        if (created) {
            analytics.accountCreated(user.getId(), "apple");
        }
        return toAuthResponse(user, created, nativeClient);
    }

    @Transactional
    public AuthResponse refresh(String refreshToken) {
        User user = refreshTokenService.rotate(refreshToken);
        return toAuthResponse(user, false, true);
    }

    @Transactional
    public void revokeRefresh(String refreshToken) {
        refreshTokenService.revoke(refreshToken);
    }

    @Transactional
    public UserResponse updateMe(UUID userId, UpdateMeRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated"));
        if (request.theme() != null) {
            user.setTheme(request.theme());
        }
        if (request.locale() != null) {
            user.setLocale(UserLocale.fromCode(request.locale()));
        }
        if (request.deckSort() != null) {
            user.setDeckSort(request.deckSort());
        }
        if (request.studyOrder() != null) {
            user.setStudyOrder(request.studyOrder());
        }
        if (request.studyScope() != null) {
            user.setStudyScope(request.studyScope());
        }
        if (request.restudyWait() != null) {
            user.setRestudyWait(request.restudyWait());
        }
        if (request.teacherMode() != null) {
            user.setTeacherMode(request.teacherMode());
        }
        if (request.displayName() != null) {
            String name = request.displayName().trim();
            if (name.isEmpty()) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
            }
            user.setDisplayName(name);
        }
        if (request.listenPauseSeconds() != null) {
            int seconds = request.listenPauseSeconds();
            if (seconds < 0 || seconds > 60) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
            }
            user.setListenPauseSeconds(seconds);
        }
        if (request.listenSideFirst() != null) {
            user.setListenSideFirst(request.listenSideFirst());
        }
        if (request.listenRepeat() != null) {
            user.setListenRepeat(request.listenRepeat());
        }
        if (request.listenAnnounce() != null) {
            user.setListenAnnounce(request.listenAnnounce());
        }
        if (request.listenSleepMinutes() != null) {
            int minutes = request.listenSleepMinutes();
            if (!LISTEN_SLEEP_MINUTES.contains(minutes)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
            }
            user.setListenSleepMinutes(minutes);
        }
        if (request.listenSpeechRate() != null) {
            double rate = request.listenSpeechRate();
            if (rate < 0.5 || rate > 1.25) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
            }
            user.setListenSpeechRate(nearestListenSpeechRate(rate));
        }
        if (request.listenQuestionTwice() != null) {
            user.setListenQuestionTwice(request.listenQuestionTwice());
        }
        if (request.listenAnswerTwice() != null) {
            user.setListenAnswerTwice(request.listenAnswerTwice());
        }
        if (request.zipconvoPair() != null) {
            ZipconvoPair pair = ZipconvoPair.clean(request.zipconvoPair());
            if (pair == null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
            }
            user.setZipconvoPair(pair.write());
        }
        return toUserResponse(user);
    }

    @Transactional
    public UserResponse verifyEmail(UUID userId, String code) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated"));
        emailVerificationService.verify(user, code);
        return toUserResponse(userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated")));
    }

    @Transactional
    public UserResponse resendVerification(UUID userId) {
        return resendVerification(userId, AppBrand.ZIPDECK);
    }

    @Transactional
    public UserResponse resendVerification(UUID userId, String brand) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated"));
        emailVerificationService.issueAndSend(user, brand);
        return toUserResponse(user);
    }

    private AuthResponse toAuthResponse(User user, boolean newAccount, boolean nativeClient) {
        UserPrincipal principal = new UserPrincipal(user.getId(), user.getEmail(), user.getDisplayName());
        String refreshToken = nativeClient ? refreshTokenService.issue(user) : null;
        return new AuthResponse(jwtService.createToken(principal), toUserResponse(user), newAccount, refreshToken);
    }

    public static UserResponse toUserResponse(User user) {
        Theme theme = user.getTheme() == null ? Theme.DARK : user.getTheme();
        UserLocale locale = user.getLocale() == null ? UserLocale.EN : user.getLocale();
        DeckSort deckSort = user.getDeckSort() == null ? DeckSort.NEWEST : user.getDeckSort();
        StudyOrder studyOrder = user.getStudyOrder() == null ? StudyOrder.POSITION : user.getStudyOrder();
        StudyScope studyScope = user.getStudyScope() == null ? StudyScope.DUE_ONLY : user.getStudyScope();
        RestudyWait restudyWait = user.getRestudyWait() == null ? RestudyWait.ONE_DAY : user.getRestudyWait();
        int listenPauseSeconds = user.getListenPauseSeconds();
        if (listenPauseSeconds < 0 || listenPauseSeconds > 60) {
            listenPauseSeconds = 4;
        }
        ListenSideFirst listenSideFirst = user.getListenSideFirst() == null
                ? ListenSideFirst.FRONT
                : user.getListenSideFirst();
        int listenSleepMinutes = LISTEN_SLEEP_MINUTES.contains(user.getListenSleepMinutes())
                ? user.getListenSleepMinutes()
                : 0;
        double listenSpeechRate = nearestListenSpeechRate(user.getListenSpeechRate());
        return new UserResponse(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                theme,
                locale.toCode(),
                deckSort,
                studyOrder,
                studyScope,
                restudyWait,
                ProAccess.allowed(user),
                user.getProExpiresAt(),
                user.isAdmin(),
                user.isTeacherMode(),
                user.isEmailVerified(),
                AccountService.hasPassword(user),
                listenPauseSeconds,
                listenSideFirst,
                user.isListenRepeat(),
                user.isListenAnnounce(),
                listenSleepMinutes,
                listenSpeechRate,
                user.isListenQuestionTwice(),
                user.isListenAnswerTwice(),
                hasAppleSub(user),
                ZipconvoPair.read(user.getZipconvoPair()));
    }

    private static boolean appleOnly(User user) {
        return hasAppleSub(user) && !hasGoogleSub(user);
    }

    private static boolean hasAppleSub(User user) {
        return user.getAppleSub() != null && !user.getAppleSub().isBlank();
    }

    private static boolean hasGoogleSub(User user) {
        return user.getGoogleSub() != null && !user.getGoogleSub().isBlank();
    }

    private static double nearestListenSpeechRate(double rate) {
        if (rate < 0.5 || rate > 1.25 || Double.isNaN(rate)) {
            return 1.0;
        }
        double best = 1.0;
        double bestDelta = Double.MAX_VALUE;
        for (double step : LISTEN_SPEECH_RATES) {
            double delta = Math.abs(step - rate);
            if (delta < bestDelta) {
                best = step;
                bestDelta = delta;
            }
        }
        return best;
    }

    private static String displayNameFrom(GoogleTokenService.GoogleProfile profile, String email) {
        String name = profile.name() == null ? "" : profile.name().trim();
        if (name.isEmpty()) {
            int at = email.indexOf('@');
            name = at > 0 ? email.substring(0, at) : email;
        }
        return name.length() > 100 ? name.substring(0, 100) : name;
    }

    private static String displayNameFromApple(String fullName, String email) {
        String name = fullName == null ? "" : fullName.trim();
        if (name.isEmpty()) {
            int at = email == null ? -1 : email.indexOf('@');
            name = at > 0 ? email.substring(0, at) : (email == null ? "Apple" : email);
        }
        return name.length() > 100 ? name.substring(0, 100) : name;
    }
}
