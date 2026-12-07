CREATE INDEX idx_language_conversations_pair_created
    ON language_conversations (user_id, native_language, target_language, created_at, id);
