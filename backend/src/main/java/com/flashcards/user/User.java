package com.flashcards.user;

import java.time.Instant;
import java.util.UUID;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(length = 36, columnDefinition = "CHAR(36)")
    private UUID id;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "password_hash")
    private String passwordHash;

    @Column(name = "google_sub", unique = true, length = 255)
    private String googleSub;

    @Column(name = "apple_sub", unique = true, length = 255)
    private String appleSub;

    @Column(name = "display_name", nullable = false, length = 100)
    private String displayName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Theme theme = Theme.DARK;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private UserLocale locale = UserLocale.EN;

    @Enumerated(EnumType.STRING)
    @Column(name = "deck_sort", nullable = false, length = 16)
    private DeckSort deckSort = DeckSort.NEWEST;

    @Enumerated(EnumType.STRING)
    @Column(name = "study_order", nullable = false, length = 16)
    private StudyOrder studyOrder = StudyOrder.POSITION;

    @Enumerated(EnumType.STRING)
    @Column(name = "study_scope", nullable = false, length = 16)
    private StudyScope studyScope = StudyScope.DUE_ONLY;

    @Enumerated(EnumType.STRING)
    @Column(name = "restudy_wait", nullable = false, length = 16)
    private RestudyWait restudyWait = RestudyWait.ONE_DAY;

    @Column(name = "listen_pause_seconds", nullable = false)
    private int listenPauseSeconds = 4;

    @Enumerated(EnumType.STRING)
    @Column(name = "listen_side_first", nullable = false, length = 8)
    private ListenSideFirst listenSideFirst = ListenSideFirst.FRONT;

    @Column(name = "listen_repeat", nullable = false)
    private boolean listenRepeat;

    @Column(name = "listen_announce", nullable = false)
    private boolean listenAnnounce = true;

    @Column(name = "listen_sleep_minutes", nullable = false)
    private int listenSleepMinutes;

    @Column(name = "listen_speech_rate", nullable = false, columnDefinition = "decimal(3,2)")
    private double listenSpeechRate = 1.0;

    @Column(name = "listen_question_twice", nullable = false)
    private boolean listenQuestionTwice;

    @Column(name = "listen_answer_twice", nullable = false)
    private boolean listenAnswerTwice;

    @Column(name = "zipconvo_pair", columnDefinition = "TEXT")
    private String zipconvoPair;

    @Column(name = "pro_licensed", nullable = false)
    private boolean proLicensed;

    @Column(name = "pro_expires_at")
    private Instant proExpiresAt;

    @Column(name = "stripe_customer_id", unique = true, length = 255)
    private String stripeCustomerId;

    @Column(name = "agent_included_credits", nullable = false)
    private int agentIncludedCredits;

    @Column(name = "agent_addon_credits", nullable = false)
    private int agentAddonCredits;

    @Column(name = "agent_credit_period", length = 7)
    private String agentCreditPeriod;

    @Column(nullable = false)
    private boolean admin;

    @Column(name = "teacher_mode", nullable = false)
    private boolean teacherMode;

    @Column(name = "email_verified", nullable = false)
    private boolean emailVerified = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        if (theme == null) {
            theme = Theme.DARK;
        }
        if (locale == null) {
            locale = UserLocale.EN;
        }
        if (deckSort == null) {
            deckSort = DeckSort.NEWEST;
        }
        if (studyOrder == null) {
            studyOrder = StudyOrder.POSITION;
        }
        if (studyScope == null) {
            studyScope = StudyScope.DUE_ONLY;
        }
        if (restudyWait == null) {
            restudyWait = RestudyWait.ONE_DAY;
        }
        if (listenSideFirst == null) {
            listenSideFirst = ListenSideFirst.FRONT;
        }
        if (listenPauseSeconds < 0 || listenPauseSeconds > 60) {
            listenPauseSeconds = 4;
        }
        if (listenSpeechRate < 0.5 || listenSpeechRate > 1.25) {
            listenSpeechRate = 1.0;
        }
    }
}
