package app.tracker.category;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import app.tracker.user.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    public record CategoryDto(UUID id, String name, String emoji, String color, CategoryType type,
                              BigDecimal monthlyLimit, Tag defaultTag, int sortOrder) {
        public static CategoryDto of(Category c) {
            return new CategoryDto(c.getId(), c.getName(), c.getEmoji(), c.getColor(), c.getType(),
                c.getMonthlyLimit(), c.getDefaultTag(), c.getSortOrder());
        }
    }

    public record CreateCategory(
        @NotBlank @Size(max = 40) String name,
        @NotBlank @Size(max = 16) String emoji,
        @NotBlank @Pattern(regexp = "#[0-9A-Fa-f]{6}") String color,
        CategoryType type,
        @DecimalMin("0") BigDecimal monthlyLimit,
        Tag defaultTag) {}

    /** Only the fields sent are changed. clearLimit / clearDefaultTag remove those values. */
    public record UpdateCategory(
        @Size(min = 1, max = 40) String name,
        @Size(min = 1, max = 16) String emoji,
        @Pattern(regexp = "#[0-9A-Fa-f]{6}") String color,
        @DecimalMin("0") BigDecimal monthlyLimit,
        Boolean clearLimit,
        Tag defaultTag,
        Boolean clearDefaultTag) {}

    public record Reorder(@NotEmpty List<UUID> ids) {}

    public record MergeResult(int movedEntries, CategoryDto target) {}

    private final CategoryService service;

    public CategoryController(CategoryService service) {
        this.service = service;
    }

    @GetMapping
    public List<CategoryDto> list(@AuthenticationPrincipal Jwt jwt) {
        return service.list(CurrentUser.id(jwt)).stream().map(CategoryDto::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryDto create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateCategory req) {
        return CategoryDto.of(service.create(CurrentUser.id(jwt), req));
    }

    @PatchMapping("/{id}")
    public CategoryDto update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                              @Valid @RequestBody UpdateCategory req) {
        return CategoryDto.of(service.update(CurrentUser.id(jwt), id, req));
    }

    @PutMapping("/order")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reorder(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Reorder req) {
        service.reorder(CurrentUser.id(jwt), req.ids());
    }

    /** Moves every entry of {id} into {targetId}, then removes {id}. */
    @PostMapping("/{id}/merge-into/{targetId}")
    public MergeResult merge(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID targetId) {
        return service.merge(CurrentUser.id(jwt), id, targetId);
    }

    /** Only allowed for a category with no entries; otherwise merge it. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        service.delete(CurrentUser.id(jwt), id);
    }
}
