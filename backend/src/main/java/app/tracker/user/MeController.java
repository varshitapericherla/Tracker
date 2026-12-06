package app.tracker.user;

import java.math.BigDecimal;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** The signed-in user's profile and preferences. */
@RestController
@RequestMapping("/api/me")
public class MeController {

    public record UserDto(UUID id, String email, String name, String currency, BigDecimal monthlyBudget,
                          int cycleStartDay, String theme, String accent) {
        public static UserDto of(User u) {
            return new UserDto(u.getId(), u.getEmail(), u.getName(), u.getCurrency(), u.getMonthlyBudget(),
                u.getCycleStartDay(), u.getTheme(), u.getAccent());
        }
    }

    /** Every field is optional: only the ones sent are changed. */
    public record UpdateMe(
        @Size(min = 1, max = 80) String name,
        @DecimalMin("0") BigDecimal monthlyBudget,
        Boolean clearBudget,
        @Min(1) @Max(28) Integer cycleStartDay,
        @Pattern(regexp = "dark|light|auto") String theme,
        @Pattern(regexp = "lime|lavender") String accent) {}

    private final UserRepository users;

    public MeController(UserRepository users) {
        this.users = users;
    }

    @GetMapping
    public UserDto me(@AuthenticationPrincipal Jwt jwt) {
        return UserDto.of(load(jwt));
    }

    @PatchMapping
    @Transactional
    public UserDto update(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody UpdateMe req) {
        User u = load(jwt);
        if (req.name() != null) u.setName(req.name().trim());
        if (req.monthlyBudget() != null) u.setMonthlyBudget(req.monthlyBudget());
        if (Boolean.TRUE.equals(req.clearBudget())) u.setMonthlyBudget(null);
        if (req.cycleStartDay() != null) u.setCycleStartDay(req.cycleStartDay());
        if (req.theme() != null) u.setTheme(req.theme());
        if (req.accent() != null) u.setAccent(req.accent());
        return UserDto.of(u);
    }

    private User load(Jwt jwt) {
        return users.findById(CurrentUser.id(jwt))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account not found"));
    }
}
