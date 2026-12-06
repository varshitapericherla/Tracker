package app.tracker.ai;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import app.tracker.ai.AiService.ParsedEntry;
import app.tracker.ai.AiService.Review;
import app.tracker.ai.AiService.Turn;
import app.tracker.user.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/ai")
public class AiController {

    public record Status(boolean enabled, String provider, int usedToday, int dailyLimit) {}

    public record ParseRequest(@NotBlank @Size(max = 300) String text, @NotBlank String tz) {}

    public record AskRequest(@NotBlank @Size(max = 500) String question, @NotBlank String tz,
                             @Size(max = 20) List<@Valid ChatTurn> history) {}

    public record ChatTurn(@Pattern(regexp = "user|assistant") String role, @NotBlank @Size(max = 2000) String text) {}

    public record Answer(String answer) {}

    private final AiService ai;
    private final AiLimiter limiter;

    public AiController(AiService ai, AiLimiter limiter) {
        this.ai = ai;
        this.limiter = limiter;
    }

    @GetMapping("/status")
    public Status status(@AuthenticationPrincipal Jwt jwt) {
        return new Status(ai.enabled(), "Google Gemini", limiter.usedToday(CurrentUser.id(jwt)), limiter.dailyLimit());
    }

    @PostMapping("/parse")
    public ParsedEntry parse(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ParseRequest req) {
        return ai.parse(CurrentUser.id(jwt), req.text(), req.tz());
    }

    @GetMapping("/review")
    public Review review(@AuthenticationPrincipal Jwt jwt,
                         @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                         @RequestParam(defaultValue = "Asia/Kolkata") String tz,
                         @RequestParam(defaultValue = "false") boolean refresh,
                         @RequestParam(defaultValue = "true") boolean generate) {
        return ai.review(CurrentUser.id(jwt), date, tz, refresh, generate);
    }

    @PostMapping("/ask")
    public Answer ask(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AskRequest req) {
        List<Turn> history = req.history() == null ? List.of()
            : req.history().stream().map(t -> new Turn(t.role(), t.text())).toList();
        return new Answer(ai.ask(CurrentUser.id(jwt), req.question(), history, req.tz()));
    }
}
