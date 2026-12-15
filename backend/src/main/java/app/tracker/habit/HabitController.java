package app.tracker.habit;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import app.tracker.habit.Habit.Kind;
import app.tracker.habit.Habit.MoneyRule;
import app.tracker.habit.Habit.Schedule;
import app.tracker.habit.HabitEngine.State;
import app.tracker.habit.HabitEngine.Stats;
import app.tracker.user.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/habits")
public class HabitController {

    public record HabitInput(
        @NotBlank @Size(max = 40) String name,
        @NotBlank @Size(max = 16) String emoji,
        @NotBlank @Pattern(regexp = "#[0-9A-Fa-f]{6}") String color,
        @NotNull Kind kind,
        Integer target,
        @NotNull Schedule schedule,
        Integer weekdaysMask,
        Integer monthDaysMask,
        Integer timesPerPeriod,
        Integer everyHours,
        String windowFrom,
        String windowUntil,
        MoneyRule moneyRule,
        UUID categoryId,
        BigDecimal amount,
        @Size(max = 24) List<String> reminders) {}

    public record LogInput(@NotNull LocalDate day, Integer value, Boolean skipped) {}

    /** Today for one habit. spentSoFar / limit are set for money habits. */
    public record TodayView(LocalDate day, boolean due, int value, int target, boolean skipped, State state,
                            BigDecimal spentSoFar, BigDecimal limit) {}

    public record HabitView(UUID id, String name, String emoji, String color, Kind kind, int target,
                            Schedule schedule, int weekdaysMask, int monthDaysMask, int timesPerPeriod,
                            Integer everyHours, String windowFrom, String windowUntil,
                            MoneyRule moneyRule, UUID categoryId, BigDecimal amount,
                            List<String> reminders, LocalDate startDate, int sortOrder, String scheduleText,
                            TodayView today, Stats stats, List<State> last7) {}

    public record DayHistory(LocalDate day, State state, int value) {}

    public record HabitHistory(HabitView habit, List<DayHistory> days) {}

    public record Reorder(@NotEmpty List<UUID> ids) {}

    private final HabitService service;

    public HabitController(HabitService service) {
        this.service = service;
    }

    @GetMapping
    public List<HabitView> list(@AuthenticationPrincipal Jwt jwt,
                                @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                @RequestParam(defaultValue = "Asia/Kolkata") String tz) {
        ZoneId zone = ZoneId.of(tz);
        return service.list(CurrentUser.id(jwt), today(date, zone), zone);
    }

    @GetMapping("/{id}/history")
    public HabitHistory history(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                @RequestParam(defaultValue = "Asia/Kolkata") String tz) {
        ZoneId zone = ZoneId.of(tz);
        return service.history(CurrentUser.id(jwt), id, from, to, LocalDate.now(zone), zone);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public HabitView create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody HabitInput in,
                            @RequestParam(defaultValue = "Asia/Kolkata") String tz) {
        ZoneId zone = ZoneId.of(tz);
        return service.create(CurrentUser.id(jwt), in, LocalDate.now(zone), zone);
    }

    @PutMapping("/{id}")
    public HabitView update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody HabitInput in,
                            @RequestParam(defaultValue = "Asia/Kolkata") String tz) {
        ZoneId zone = ZoneId.of(tz);
        return service.update(CurrentUser.id(jwt), id, in, LocalDate.now(zone), zone);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        service.delete(CurrentUser.id(jwt), id);
    }

    @PostMapping("/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reorder(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Reorder in) {
        service.reorder(CurrentUser.id(jwt), in.ids());
    }

    @PutMapping("/{id}/log")
    public HabitView log(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody LogInput in,
                         @RequestParam(defaultValue = "Asia/Kolkata") String tz) {
        ZoneId zone = ZoneId.of(tz);
        return service.log(CurrentUser.id(jwt), id, in, LocalDate.now(zone), zone);
    }

    private static LocalDate today(LocalDate date, ZoneId zone) {
        return date != null ? date : LocalDate.now(zone);
    }
}
