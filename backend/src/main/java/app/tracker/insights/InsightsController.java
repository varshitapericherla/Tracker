package app.tracker.insights;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import app.tracker.category.Tag;
import app.tracker.user.CurrentUser;

@RestController
@RequestMapping("/api/insights")
public class InsightsController {

    public record CategorySpend(UUID categoryId, String name, String emoji, String color,
                                BigDecimal spent, BigDecimal limit, int entries) {}

    public record Insights(
        Period.Kind kind, LocalDate start, LocalDate end,
        BigDecimal spent,
        BigDecimal received,
        BigDecimal budget,          // null when no budget is set (or not a month view)
        BigDecimal budgetLeft,
        BigDecimal safeToSpendPerDay,
        int daysLeft,
        BigDecimal previousSpentSoFar, // previous period, same number of days in
        List<CategorySpend> byCategory,
        Map<Tag, BigDecimal> byTag,
        BigDecimal untagged,
        BigDecimal owedToYou) {}       // all-time balance of "Owe me" style categories

    private final InsightsService service;

    public InsightsController(InsightsService service) {
        this.service = service;
    }

    @GetMapping
    public Insights get(@AuthenticationPrincipal Jwt jwt,
                        @RequestParam(defaultValue = "MONTH") Period.Kind period,
                        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                        @RequestParam(defaultValue = "Asia/Kolkata") String tz) {
        ZoneId zone = ZoneId.of(tz);
        return service.compute(CurrentUser.id(jwt), period, date != null ? date : LocalDate.now(zone), zone);
    }
}
