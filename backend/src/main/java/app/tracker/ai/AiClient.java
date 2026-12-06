package app.tracker.ai;

import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * The only place the app talks to an AI model. Swapping provider means writing
 * another implementation of this interface; nothing else changes.
 */
public interface AiClient {

    /** A function the model may call while answering (e.g. "get_spending"). */
    record Tool(String name, String description, Map<String, Object> parameters,
                Function<Map<String, Object>, Object> run) {}

    /** False when no API key is configured: AI features are then switched off. */
    boolean enabled();

    /** One request whose answer must be JSON matching {@code schema}. Returns the JSON text. */
    String json(String system, String prompt, Map<String, Object> schema);

    /** Answers in plain text, calling {@code tools} as often as it needs (bounded). */
    String chat(String system, String prompt, List<Tool> tools);
}
