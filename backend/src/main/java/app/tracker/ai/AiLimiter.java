package app.tracker.ai;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Cost control: each person gets a fixed number of AI requests per day (UTC). */
@Component
public class AiLimiter {

    private final JdbcTemplate jdbc;
    private final int dailyLimit;

    public AiLimiter(JdbcTemplate jdbc, @Value("${app.ai.daily-limit}") int dailyLimit) {
        this.jdbc = jdbc;
        this.dailyLimit = dailyLimit;
    }

    public int dailyLimit() { return dailyLimit; }

    public int usedToday(UUID userId) {
        Integer used = jdbc.query("select calls from ai_usage where user_id = ? and day = ?",
            rs -> rs.next() ? rs.getInt(1) : 0, userId, today());
        return used == null ? 0 : used;
    }

    /** Counts one AI request, or refuses it when today's limit is reached. */
    @Transactional(propagation = Propagation.REQUIRED)
    public void take(UUID userId) {
        Integer calls = jdbc.queryForObject("""
            insert into ai_usage (user_id, day, calls) values (?, ?, 1)
            on conflict (user_id, day) do update set calls = ai_usage.calls + 1
            returning calls
            """, Integer.class, userId, today());
        if (calls != null && calls > dailyLimit) {
            throw new AiException(HttpStatus.TOO_MANY_REQUESTS,
                "You've used today's " + dailyLimit + " AI requests. They reset tomorrow.");
        }
    }

    private static LocalDate today() {
        return LocalDate.now(ZoneOffset.UTC);
    }
}
