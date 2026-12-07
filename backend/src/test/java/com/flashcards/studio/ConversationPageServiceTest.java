package com.flashcards.studio;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import com.flashcards.billing.ExpiredStoreSubscriptionRefresh;
import com.flashcards.common.ApiException;
import com.flashcards.user.User;
import com.flashcards.user.UserRepository;

import jakarta.persistence.EntityManager;

@ExtendWith(MockitoExtension.class)
class ConversationPageServiceTest {

    private static final UUID USER_ID = UUID.fromString("00000000-0000-0000-0000-000000000061");

    @Mock
    private EntityManager entityManager;
    @Mock
    private LanguageConversationRepository conversationRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ExpiredStoreSubscriptionRefresh expiredStoreSubscriptionRefresh;

    private ConversationPageService pageService;
    private User user;

    @BeforeEach
    void setUp() {
        pageService = new ConversationPageService(entityManager, conversationRepository, userRepository, expiredStoreSubscriptionRefresh);
        user = new User();
        user.setId(USER_ID);
        user.setProLicensed(true);
        lenient().when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));
    }

    @Test
    void cursorRoundTripsTheCreatedTimeAndId() {
        UUID id = UUID.fromString("00000000-0000-0000-0000-000000000062");
        Instant createdAt = Instant.parse("2026-12-01T10:15:30.123456Z");

        ConversationPageService.Cursor decoded =
                ConversationPageService.Cursor.decode(new ConversationPageService.Cursor(createdAt, id).encode());

        assertEquals(createdAt, decoded.createdAt());
        assertEquals(id, decoded.id());
        assertNull(ConversationPageService.Cursor.decode(" "));
    }

    @Test
    void rejectsABrokenCursor() {
        ApiException error = assertThrows(ApiException.class, () -> ConversationPageService.Cursor.decode("not-a-cursor"));

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatus());
    }

    @Test
    void searchEscapesWildcardsAndIgnoresBlankText() {
        assertEquals("%50!% off!_now!!%", ConversationPageService.likePattern("  50% OFF_now!  "));
        assertNull(ConversationPageService.likePattern("   "));
        assertNull(ConversationPageService.likePattern(null));
        assertEquals(82, ConversationPageService.likePattern("a".repeat(200)).length());
    }

    @Test
    void readsTheTabFilter() {
        assertNull(ConversationPageService.statusFilter(null));
        assertNull(ConversationPageService.statusFilter("all"));
        assertEquals(ConversationPageService.StatusFilter.LEARNED, ConversationPageService.statusFilter("Learned"));
        assertEquals(ConversationPageService.StatusFilter.PRACTICING, ConversationPageService.statusFilter("practicing"));
        assertThrows(ApiException.class, () -> ConversationPageService.statusFilter("archived"));
    }

    @Test
    void batchKeepsTheRequestedOrderAndSkipsOtherUsersConversations() {
        LanguageConversation first = scene("00000000-0000-0000-0000-000000000071", "First");
        LanguageConversation second = scene("00000000-0000-0000-0000-000000000072", "Second");
        UUID missing = UUID.fromString("00000000-0000-0000-0000-000000000073");
        when(conversationRepository.findByIdInAndUser_Id(any(), eq(USER_ID))).thenReturn(List.of(first, second));

        List<LanguageConversationResponse> found = pageService.batch(USER_ID, List.of(second.getId(), missing, first.getId(), second.getId()));

        assertEquals(List.of("Second", "First"), found.stream().map(LanguageConversationResponse::title).toList());
        assertEquals(1, found.get(0).turns().size());
    }

    @Test
    void batchRefusesMoreThanFortyConversations() {
        List<UUID> ids = new ArrayList<>();
        IntStream.range(0, 41).forEach(index -> ids.add(UUID.randomUUID()));

        ApiException error = assertThrows(ApiException.class, () -> pageService.batch(USER_ID, ids));

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatus());
    }

    private LanguageConversation scene(String id, String title) {
        LanguageConversation conversation = new LanguageConversation();
        conversation.setId(UUID.fromString(id));
        conversation.setUser(user);
        conversation.setTitle(title);
        conversation.setScenario("cafe");
        conversation.setLevel(LanguageLevel.A2);
        conversation.setNativeLanguage("en-US");
        conversation.setTargetLanguage("es-ES");
        conversation.setYourRole("customer");
        conversation.setTheirRole("barista");
        conversation.setStatus(LanguageSceneStatus.LEARNING);
        LanguageTurn turn = new LanguageTurn();
        turn.setRole(LanguageTurnRole.YOU);
        turn.setSpeaker("you");
        turn.setNativeText("A coffee.");
        turn.setTargetText("Un café.");
        conversation.setTurns(List.of(turn));
        return conversation;
    }
}
