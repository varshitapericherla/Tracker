package app.tracker.importexport;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import app.tracker.category.CategoryController.CreateCategory;
import app.tracker.user.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api")
public class ImportExportController {

    /** About 20k rows of Tappy CSV. */
    private static final int MAX_CSV_CHARS = 3_000_000;

    public record PreviewRequest(@NotBlank @Size(max = MAX_CSV_CHARS) String csv, @NotBlank String tz) {}

    public record CsvCategory(String name, int rows, BigDecimal total, UUID suggestedCategoryId, String suggestedEmoji) {}

    public record Preview(int rows, LocalDate from, LocalDate to, int likelyDuplicates,
                          List<CsvCategory> categories, int errorCount, List<String> errors) {}

    /** Each CSV category goes to an existing category (categoryId) or a new one (create). */
    public record Mapping(@NotBlank String csvName, UUID categoryId, @Valid CreateCategory create) {}

    public record ImportRequest(@NotBlank @Size(max = 255) String fileName,
                                @NotBlank @Size(max = MAX_CSV_CHARS) String csv,
                                @NotBlank String tz,
                                @NotEmpty @Size(max = 200) List<@Valid Mapping> mapping) {}

    public record ImportResult(UUID batchId, int imported, int skipped, int categoriesCreated, int errorRows) {}

    public record BatchDto(UUID id, String fileName, int rowsImported, int rowsSkipped, Instant createdAt) {
        static BatchDto of(ImportBatch b) {
            return new BatchDto(b.getId(), b.getFileName(), b.getRowsImported(), b.getRowsSkipped(), b.getCreatedAt());
        }
    }

    public record UndoResult(int removed) {}

    private final ImportService imports;
    private final ExportService exports;

    public ImportExportController(ImportService imports, ExportService exports) {
        this.imports = imports;
        this.exports = exports;
    }

    @PostMapping("/import/preview")
    public Preview preview(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PreviewRequest req) {
        return imports.preview(CurrentUser.id(jwt), req.csv(), req.tz());
    }

    @PostMapping("/import")
    public ImportResult importCsv(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ImportRequest req) {
        return imports.importCsv(CurrentUser.id(jwt), req);
    }

    @GetMapping("/import/batches")
    public List<BatchDto> batches(@AuthenticationPrincipal Jwt jwt) {
        return imports.batches(CurrentUser.id(jwt)).stream().map(BatchDto::of).toList();
    }

    @DeleteMapping("/import/batches/{id}")
    public UndoResult undo(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return new UndoResult(imports.undo(CurrentUser.id(jwt), id));
    }

    /** Same format as Tappy, so the file can be imported again here or opened in Excel. */
    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@AuthenticationPrincipal Jwt jwt,
                                         @RequestParam(defaultValue = "Asia/Kolkata") String tz) {
        String csv = exports.csv(CurrentUser.id(jwt), tz);
        String fileName = "tracker-expenses-" + LocalDate.now() + ".csv";
        return ResponseEntity.ok()
            .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "\"")
            .body(csv.getBytes(StandardCharsets.UTF_8));
    }
}
