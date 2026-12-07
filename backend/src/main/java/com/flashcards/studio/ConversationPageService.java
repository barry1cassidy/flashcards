package com.flashcards.studio;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.flashcards.billing.ExpiredStoreSubscriptionRefresh;
import com.flashcards.billing.ProAccess;
import com.flashcards.card.CardLanguages;
import com.flashcards.common.ApiException;
import com.flashcards.user.User;
import com.flashcards.user.UserRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;

@Service
public class ConversationPageService {

    static final int DEFAULT_LIMIT = 20;
    static final int MAX_LIMIT = 50;
    static final int MAX_BATCH = 40;
    private static final int MAX_QUERY_CHARS = 80;

    private final EntityManager entityManager;
    private final LanguageConversationRepository conversationRepository;
    private final UserRepository userRepository;
    private final ExpiredStoreSubscriptionRefresh expiredStoreSubscriptionRefresh;

    public ConversationPageService(
            EntityManager entityManager,
            LanguageConversationRepository conversationRepository,
            UserRepository userRepository,
            ExpiredStoreSubscriptionRefresh expiredStoreSubscriptionRefresh) {
        this.entityManager = entityManager;
        this.conversationRepository = conversationRepository;
        this.userRepository = userRepository;
        this.expiredStoreSubscriptionRefresh = expiredStoreSubscriptionRefresh;
    }

    @Transactional(readOnly = true)
    public ConversationPageResponse page(
            UUID userId,
            String nativeLanguage,
            String targetLanguage,
            String status,
            String level,
            String query,
            String cursor,
            Integer limit) {
        User user = requireProUser(userId);
        String nativeCode = CardLanguages.normalize(nativeLanguage, CardLanguages.fromUserLocale(user.getLocale()));
        String targetCode = CardLanguages.normalize(targetLanguage, CardLanguages.DEFAULT);
        Filter filter = new Filter(
                user.getId(),
                nativeCode,
                targetCode,
                statusFilter(status),
                level == null || level.isBlank() ? null : LanguageLevel.from(level),
                likePattern(query));
        int size = limit == null ? DEFAULT_LIMIT : Math.max(1, Math.min(MAX_LIMIT, limit));
        Cursor after = Cursor.decode(cursor);

        List<LanguageConversationRow> rows = rows(filter, after, size + 1);
        String nextCursor = null;
        if (rows.size() > size) {
            rows = rows.subList(0, size);
            LanguageConversationRow last = rows.get(rows.size() - 1);
            nextCursor = new Cursor(last.createdAt(), last.id()).encode();
        }
        Filter countFilter = filter.withoutStatus();
        long learned = count(countFilter.withStatus(StatusFilter.LEARNED));
        long practicing = count(countFilter.withStatus(StatusFilter.PRACTICING));
        long pairTotal = conversationRepository.countByUser_IdAndNativeLanguageAndTargetLanguage(user.getId(), nativeCode, targetCode);
        return new ConversationPageResponse(
                rows.stream().map(LanguageConversationRow::toResponse).toList(), nextCursor, practicing, learned, pairTotal);
    }

    @Transactional(readOnly = true)
    public List<LanguageConversationResponse> batch(UUID userId, List<UUID> ids) {
        User user = requireProUser(userId);
        List<UUID> unique = ids == null ? List.of() : ids.stream().filter(id -> id != null).distinct().toList();
        if (unique.isEmpty()) {
            return List.of();
        }
        if (unique.size() > MAX_BATCH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Choose up to 40 conversations");
        }
        Map<UUID, LanguageConversation> byId = new LinkedHashMap<>();
        for (LanguageConversation conversation : conversationRepository.findByIdInAndUser_Id(unique, user.getId())) {
            byId.put(conversation.getId(), conversation);
        }
        List<LanguageConversationResponse> found = new ArrayList<>();
        for (UUID id : unique) {
            LanguageConversation conversation = byId.get(id);
            if (conversation != null) {
                found.add(LanguageStudioService.toResponse(conversation, true));
            }
        }
        return found;
    }

    private List<LanguageConversationRow> rows(Filter filter, Cursor after, int max) {
        Map<String, Object> params = new LinkedHashMap<>();
        StringBuilder jpql = new StringBuilder()
                .append("SELECT new com.flashcards.studio.LanguageConversationRow(")
                .append("c.id, c.title, c.scenario, c.customPrompt, c.level, c.nativeLanguage, c.targetLanguage, ")
                .append("c.yourRole, c.theirRole, c.status, c.usedLearned, c.sample, s.slug, size(c.turns), ")
                .append("c.ratedAt, c.createdAt, c.updatedAt, c.deckId) ")
                .append("FROM LanguageConversation c LEFT JOIN c.sampleScene s ");
        where(jpql, params, filter);
        if (after != null) {
            jpql.append(" AND (c.createdAt < :afterAt OR (c.createdAt = :afterAt AND c.id < :afterId))");
            params.put("afterAt", after.createdAt());
            params.put("afterId", after.id());
        }
        jpql.append(" ORDER BY c.createdAt DESC, c.id DESC");
        TypedQuery<LanguageConversationRow> typed = entityManager.createQuery(jpql.toString(), LanguageConversationRow.class);
        params.forEach(typed::setParameter);
        return typed.setMaxResults(max).getResultList();
    }

    private long count(Filter filter) {
        Map<String, Object> params = new LinkedHashMap<>();
        StringBuilder jpql = new StringBuilder("SELECT count(c) FROM LanguageConversation c ");
        where(jpql, params, filter);
        TypedQuery<Long> typed = entityManager.createQuery(jpql.toString(), Long.class);
        params.forEach(typed::setParameter);
        return typed.getSingleResult();
    }

    private static void where(StringBuilder jpql, Map<String, Object> params, Filter filter) {
        jpql.append("WHERE c.user.id = :userId AND c.nativeLanguage = :nativeLanguage AND c.targetLanguage = :targetLanguage");
        params.put("userId", filter.userId());
        params.put("nativeLanguage", filter.nativeLanguage());
        params.put("targetLanguage", filter.targetLanguage());
        if (filter.status() == StatusFilter.LEARNED) {
            jpql.append(" AND c.status = :learned");
            params.put("learned", LanguageSceneStatus.LEARNED);
        } else if (filter.status() == StatusFilter.PRACTICING) {
            jpql.append(" AND c.status <> :learned");
            params.put("learned", LanguageSceneStatus.LEARNED);
        }
        if (filter.level() != null) {
            jpql.append(" AND c.level = :level");
            params.put("level", filter.level());
        }
        if (filter.like() != null) {
            jpql.append(" AND lower(c.title) LIKE :like ESCAPE '!'");
            params.put("like", filter.like());
        }
    }

    static StatusFilter statusFilter(String value) {
        if (value == null || value.isBlank() || value.equalsIgnoreCase("all")) {
            return null;
        }
        return switch (value.trim().toLowerCase(Locale.ROOT)) {
            case "learned" -> StatusFilter.LEARNED;
            case "practicing" -> StatusFilter.PRACTICING;
            default -> throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
        };
    }

    static String likePattern(String query) {
        if (query == null) {
            return null;
        }
        String trimmed = query.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_QUERY_CHARS) {
            trimmed = trimmed.substring(0, MAX_QUERY_CHARS);
        }
        String escaped = trimmed.toLowerCase(Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        return "%" + escaped + "%";
    }

    private User requireProUser(UUID userId) {
        expiredStoreSubscriptionRefresh.refresh(userId);
        User user = userRepository
                .findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated"));
        ProAccess.require(user);
        return user;
    }

    enum StatusFilter {
        PRACTICING,
        LEARNED
    }

    record Filter(
            UUID userId,
            String nativeLanguage,
            String targetLanguage,
            StatusFilter status,
            LanguageLevel level,
            String like) {

        Filter withoutStatus() {
            return withStatus(null);
        }

        Filter withStatus(StatusFilter next) {
            return new Filter(userId, nativeLanguage, targetLanguage, next, level, like);
        }
    }

    record Cursor(Instant createdAt, UUID id) {

        String encode() {
            String raw = createdAt + "|" + id;
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
        }

        static Cursor decode(String value) {
            if (value == null || value.isBlank()) {
                return null;
            }
            try {
                String raw = new String(Base64.getUrlDecoder().decode(value.trim()), StandardCharsets.UTF_8);
                int split = raw.indexOf('|');
                return new Cursor(Instant.parse(raw.substring(0, split)), UUID.fromString(raw.substring(split + 1)));
            } catch (RuntimeException ex) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
            }
        }
    }
}
