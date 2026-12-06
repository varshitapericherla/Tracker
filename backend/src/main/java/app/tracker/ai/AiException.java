package app.tracker.ai;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** AI couldn't answer. The message is safe to show to the user. */
public class AiException extends ResponseStatusException {

    public AiException(HttpStatus status, String message) {
        super(status, message);
    }

    static AiException off() {
        return new AiException(HttpStatus.SERVICE_UNAVAILABLE,
            "AI is switched off on this server (no GEMINI_API_KEY).");
    }

    static AiException failed() {
        return new AiException(HttpStatus.BAD_GATEWAY, "The AI didn't answer properly. Try again in a moment.");
    }
}
