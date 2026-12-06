package app.tracker.transaction;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import app.tracker.category.Tag;
import app.tracker.transaction.TransactionService.Created;
import app.tracker.user.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/transactions")
public class TransactionController {

    public record TransactionDto(UUID id, UUID categoryId, BigDecimal amount, Instant occurredAt,
                                 String note, Tag tag, Transaction.Source source, UUID clientId) {
        public static TransactionDto of(Transaction t) {
            return new TransactionDto(t.getId(), t.getCategoryId(), t.getAmount(), t.getOccurredAt(),
                t.getNote(), t.getTag(), t.getSource(), t.getClientId());
        }
    }

    /** clientId is generated on the phone: sending the same one twice never creates a duplicate. */
    public record CreateTransaction(
        UUID clientId,
        @NotNull UUID categoryId,
        @NotNull @Digits(integer = 12, fraction = 2) BigDecimal amount,
        Instant occurredAt,
        @Size(max = 500) String note,
        Tag tag,
        /** MANUAL (default) or AI when the entry was filled in by type-to-add. */
        Transaction.Source source) {}

    public record UpdateTransaction(
        UUID categoryId,
        @Digits(integer = 12, fraction = 2) BigDecimal amount,
        Instant occurredAt,
        @Size(max = 500) String note,
        Tag tag,
        Boolean clearTag) {}

    public record MoveEntries(@NotEmpty @Size(max = 2000) List<UUID> ids, @NotNull UUID categoryId) {}

    public record EntryIds(@NotEmpty @Size(max = 2000) List<UUID> ids) {}

    public record Count(int count) {}

    private final TransactionService service;

    public TransactionController(TransactionService service) {
        this.service = service;
    }

    @GetMapping
    public List<TransactionDto> list(@AuthenticationPrincipal Jwt jwt,
                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
                                     @RequestParam(required = false) UUID categoryId) {
        return service.list(CurrentUser.id(jwt), from, to, categoryId).stream().map(TransactionDto::of).toList();
    }

    @GetMapping("/{id}")
    public TransactionDto one(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return TransactionDto.of(service.get(CurrentUser.id(jwt), id));
    }

    @PostMapping
    public ResponseEntity<TransactionDto> create(@AuthenticationPrincipal Jwt jwt,
                                                 @Valid @RequestBody CreateTransaction req) {
        Created result = service.create(CurrentUser.id(jwt), req);
        return ResponseEntity.status(result.isNew() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(TransactionDto.of(result.transaction()));
    }

    @PatchMapping("/{id}")
    public TransactionDto update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                 @Valid @RequestBody UpdateTransaction req) {
        return TransactionDto.of(service.update(CurrentUser.id(jwt), id, req));
    }

    @PostMapping("/move")
    public Count move(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody MoveEntries req) {
        return new Count(service.move(CurrentUser.id(jwt), req.ids(), req.categoryId()));
    }

    @PostMapping("/delete")
    public Count deleteMany(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody EntryIds req) {
        return new Count(service.deleteMany(CurrentUser.id(jwt), req.ids()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        service.delete(CurrentUser.id(jwt), id);
    }
}
