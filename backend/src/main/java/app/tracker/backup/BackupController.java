package app.tracker.backup;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import app.tracker.category.CategoryType;
import app.tracker.category.Tag;
import app.tracker.habit.HabitController.HabitInput;
import app.tracker.transaction.Transaction;
import app.tracker.user.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * A full backup of one account (profile, categories, entries with their tags) as one JSON file.
 * The app saves it wherever the person likes (Google Drive, Files, email) and can restore it
 * into the same or a new account. Restoring twice never duplicates entries.
 */
@RestController
@RequestMapping("/api/backup")
public class BackupController {

    public static final String FORMAT = "tracker-backup";

    public record Profile(
        @DecimalMin("0") BigDecimal monthlyBudget,
        @Min(1) @Max(28) Integer cycleStartDay,
        @Size(max = 10) String theme,
        @Size(max = 10) String accent) {}

    public record BackupCategory(
        @NotNull UUID id,
        @NotBlank @Size(max = 40) String name,
        @NotBlank @Size(max = 16) String emoji,
        @NotBlank @Pattern(regexp = "#[0-9A-Fa-f]{6}") String color,
        CategoryType type,
        @DecimalMin("0") BigDecimal monthlyLimit,
        Tag defaultTag,
        int sortOrder,
        boolean archived) {}

    public record BackupEntry(
        @NotNull UUID categoryId,
        @NotNull BigDecimal amount,
        @NotNull Instant occurredAt,
        @Size(max = 500) String note,
        Tag tag,
        Transaction.Source source) {}

    /** A habit as you'd create it, plus when it started. categoryId points into categories. */
    public record BackupHabit(@NotNull UUID id, @NotNull @Valid HabitInput habit, LocalDate startDate, int sortOrder) {}

    public record BackupHabitLog(@NotNull UUID habitId, @NotNull LocalDate day, int value, boolean skipped) {}

    public record Backup(
        @NotBlank String format,
        int version,
        Instant createdAt,
        @Valid Profile profile,
        @NotNull @Size(max = 500) List<@Valid BackupCategory> categories,
        @NotNull @Size(max = 100_000) List<@Valid BackupEntry> entries,
        @Size(max = 50) List<@Valid BackupHabit> habits,               // missing in files from before habits
        @Size(max = 200_000) List<@Valid BackupHabitLog> habitLogs) {}

    public record RestoreResult(int restored, int skipped, int categoriesCreated, int habitsCreated, int habitDaysRestored) {}

    private final BackupService backups;

    public BackupController(BackupService backups) {
        this.backups = backups;
    }

    @GetMapping
    public ResponseEntity<Backup> download(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok()
            .header(HttpHeaders.CACHE_CONTROL, "no-store")
            .body(backups.create(CurrentUser.id(jwt)));
    }

    @PostMapping("/restore")
    public RestoreResult restore(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Backup backup) {
        return backups.restore(CurrentUser.id(jwt), backup);
    }
}
