package app.tracker.habit;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import app.tracker.category.Category;
import app.tracker.category.CategoryRepository;
import app.tracker.habit.Habit.Kind;
import app.tracker.habit.Habit.MoneyRule;
import app.tracker.habit.Habit.Schedule;
import app.tracker.habit.HabitController.DayHistory;
import app.tracker.habit.HabitController.HabitHistory;
import app.tracker.habit.HabitController.HabitInput;
import app.tracker.habit.HabitController.HabitView;
import app.tracker.habit.HabitController.LogInput;
import app.tracker.habit.HabitController.TodayView;
import app.tracker.habit.HabitEngine.Log;
import app.tracker.habit.HabitEngine.State;
import app.tracker.habit.HabitEngine.Stats;
import app.tracker.insights.Period;
import app.tracker.transaction.Transaction;
import app.tracker.transaction.TransactionRepository;
import app.tracker.user.User;
import app.tracker.user.UserRepository;

/**
 * Habits, their daily logs, and money habits worked out from the person's entries.
 * Everything is computed on read from a few small queries, so there is nothing to keep in sync.
 */
@Service
@Transactional
public class HabitService {

    static final int MAX_HABITS = 50;
    static final int MAX_REMINDERS = 24;
    private static final int MAX_HISTORY_DAYS = 400;
    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    private final HabitRepository habits;
    private final CategoryRepository categories;
    private final TransactionRepository transactions;
    private final UserRepository users;
    private final JdbcTemplate jdbc;

    public HabitService(HabitRepository habits, CategoryRepository categories, TransactionRepository transactions,
                        UserRepository users, JdbcTemplate jdbc) {
        this.habits = habits;
        this.categories = categories;
        this.transactions = transactions;
        this.users = users;
        this.jdbc = jdbc;
    }

    // ---------------------------------------------------------------- reading

    @Transactional(readOnly = true)
    public List<HabitView> list(UUID userId, LocalDate today, ZoneId zone) {
        List<Habit> mine = habits.findByUserIdAndArchivedFalseOrderBySortOrderAscCreatedAtAsc(userId);
        Context ctx = context(userId, mine, today, zone);
        return mine.stream().map(h -> view(h, today, ctx)).toList();
    }

    @Transactional(readOnly = true)
    public HabitView one(UUID userId, UUID id, LocalDate today, ZoneId zone) {
        Habit h = get(userId, id);
        return view(h, today, context(userId, List.of(h), today, zone));
    }

    /** Every day from..to (at most 400) with its state, for the calendar on the detail screen. */
    @Transactional(readOnly = true)
    public HabitHistory history(UUID userId, UUID id, LocalDate from, LocalDate to, LocalDate today, ZoneId zone) {
        if (to.isBefore(from)) throw bad("to is before from");
        if (from.plusDays(MAX_HISTORY_DAYS).isBefore(to)) from = to.minusDays(MAX_HISTORY_DAYS);
        Habit h = get(userId, id);
        Context ctx = context(userId, List.of(h), today, zone);
        Map<LocalDate, Log> logs = ctx.logs.getOrDefault(h.getId(), Map.of());
        Map<LocalDate, Boolean> money = ctx.money(h);
        List<DayHistory> days = new ArrayList<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            Log l = logs.get(d);
            days.add(new DayHistory(d, HabitEngine.state(h, d, today, l, money.get(d)), l == null ? 0 : l.value()));
        }
        return new HabitHistory(view(h, today, ctx), days);
    }

    /** For the money bot: how each habit went between two dates. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> summary(UUID userId, LocalDate from, LocalDate to, LocalDate today, ZoneId zone) {
        List<Habit> mine = habits.findByUserIdAndArchivedFalseOrderBySortOrderAscCreatedAtAsc(userId);
        Context ctx = context(userId, mine, today, zone);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Habit h : mine) {
            Map<LocalDate, Log> logs = ctx.logs.getOrDefault(h.getId(), Map.of());
            Map<LocalDate, Boolean> money = ctx.money(h);
            Map<State, Integer> counts = new HashMap<>();
            for (LocalDate d = from; !d.isAfter(to) && !d.isAfter(today); d = d.plusDays(1)) {
                counts.merge(HabitEngine.state(h, d, today, logs.get(d), money.get(d)), 1, Integer::sum);
            }
            Stats s = HabitEngine.stats(h, today, logs, money);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("habit", h.getName());
            m.put("kind", h.getKind() == Kind.MONEY ? "money (" + describeMoney(h, ctx) + ", checked from entries)" : h.getKind().name().toLowerCase());
            m.put("schedule", describe(h));
            m.put("started", h.getStartDate());
            m.put("days_done", counts.getOrDefault(State.DONE, 0));
            if (!HabitEngine.perPeriod(h)) {
                m.put("days_missed", counts.getOrDefault(State.MISSED, 0) + counts.getOrDefault(State.PARTIAL, 0));
            }
            m.put("days_skipped", counts.getOrDefault(State.SKIPPED, 0));
            m.put("current_streak", s.currentStreak() + " " + s.streakUnit());
            m.put("best_streak", s.bestStreak() + " " + s.streakUnit());
            m.put("today", HabitEngine.state(h, today, today, logs.get(today), money.get(today)).name().toLowerCase());
            out.add(m);
        }
        return out;
    }

    // ---------------------------------------------------------------- writing

    public HabitView create(UUID userId, HabitInput in, LocalDate today, ZoneId zone) {
        List<Habit> mine = habits.findByUserIdAndArchivedFalseOrderBySortOrderAscCreatedAtAsc(userId);
        if (mine.size() >= MAX_HABITS) throw bad("You can have up to " + MAX_HABITS + " habits");
        int order = mine.stream().mapToInt(Habit::getSortOrder).max().orElse(-1) + 1;
        Habit h = new Habit(userId, today, order);
        apply(userId, h, in);
        habits.save(h);
        return one(userId, h.getId(), today, zone);
    }

    public HabitView update(UUID userId, UUID id, HabitInput in, LocalDate today, ZoneId zone) {
        Habit h = get(userId, id);
        apply(userId, h, in);
        habits.save(h);
        return one(userId, id, today, zone);
    }

    public void delete(UUID userId, UUID id) {
        habits.delete(get(userId, id));
    }

    public void reorder(UUID userId, List<UUID> ids) {
        Map<UUID, Habit> mine = habits.findByUserIdAndArchivedFalseOrderBySortOrderAscCreatedAtAsc(userId).stream()
            .collect(Collectors.toMap(Habit::getId, h -> h));
        int i = 0;
        for (UUID id : ids) {
            Habit h = mine.get(id);
            if (h != null) h.setSortOrder(i++);
        }
    }

    /** Sets one day's count / tick / skip. Sending the same thing twice is harmless (it's a set, not an add). */
    public HabitView log(UUID userId, UUID id, LogInput in, LocalDate today, ZoneId zone) {
        Habit h = get(userId, id);
        LocalDate day = in.day();
        if (day.isAfter(today.plusDays(1))) throw bad("That day hasn't happened yet");
        if (day.isBefore(today.minusDays(365))) throw bad("That's more than a year ago");
        boolean skipped = Boolean.TRUE.equals(in.skipped());
        int value = in.value() == null ? 0 : in.value();
        if (h.getKind() == Kind.MONEY && value != 0) throw bad("Money habits are checked from your entries");
        if (value == 0 && !skipped) {
            jdbc.update("delete from habit_logs where habit_id = ? and day = ?", h.getId(), day);
        } else {
            jdbc.update("""
                insert into habit_logs (habit_id, day, value, skipped, updated_at) values (?, ?, ?, ?, now())
                on conflict (habit_id, day) do update set value = excluded.value, skipped = excluded.skipped, updated_at = now()""",
                h.getId(), day, value, skipped);
            // Ticking an earlier day starts the habit there (not for every-N-days, whose days count from the start).
            if (day.isBefore(h.getStartDate()) && h.getSchedule() != Schedule.EVERY_N_DAYS) h.setStartDate(day);
        }
        return one(userId, id, today, zone);
    }

    // ---------------------------------------------------------------- backup

    public record LogRow(UUID habitId, LocalDate day, int value, boolean skipped) {}

    @Transactional(readOnly = true)
    public List<Habit> allForBackup(UUID userId) {
        return habits.findByUserIdAndArchivedFalseOrderBySortOrderAscCreatedAtAsc(userId);
    }

    @Transactional(readOnly = true)
    public List<LogRow> logsForBackup(UUID userId) {
        return jdbc.query("""
            select l.habit_id, l.day, l.value, l.skipped from habit_logs l join habits h on h.id = l.habit_id
            where h.user_id = ? order by l.day""",
            (rs, n) -> new LogRow(rs.getObject(1, UUID.class), rs.getObject(2, LocalDate.class), rs.getInt(3), rs.getBoolean(4)),
            userId);
    }

    /** Adds a log only when that habit has nothing for that day yet. Returns whether it was added. */
    public boolean restoreLog(UUID habitId, LocalDate day, int value, boolean skipped) {
        return jdbc.update("""
            insert into habit_logs (habit_id, day, value, skipped) values (?, ?, ?, ?)
            on conflict (habit_id, day) do nothing""", habitId, day, Math.max(0, Math.min(1000, value)), skipped) > 0;
    }

    public Habit saveRestored(Habit h) {
        return habits.saveAndFlush(h);
    }

    // ---------------------------------------------------------------- input

    public void apply(UUID userId, Habit h, HabitInput in) {
        h.setName(in.name().strip());
        h.setEmoji(in.emoji().strip());
        h.setColor(in.color());
        Kind kind = in.kind();
        Schedule schedule = in.schedule();
        if (schedule == Schedule.HOURLY && kind == Kind.MONEY) throw bad("Money habits can't be hourly");
        if (schedule == Schedule.HOURLY) kind = Kind.COUNT;
        h.setKind(kind);
        h.setSchedule(schedule);
        h.setTarget(kind == Kind.COUNT && schedule != Schedule.HOURLY ? clamp(in.target(), 1, 1000, "target") : 1);

        int weekdays = in.weekdaysMask() == null ? 127 : in.weekdaysMask();
        if (schedule == Schedule.WEEKDAYS && (weekdays < 1 || weekdays > 127)) throw bad("Pick at least one day of the week");
        h.setWeekdaysMask(schedule == Schedule.WEEKDAYS ? weekdays : 127);

        int monthDays = in.monthDaysMask() == null ? 0 : in.monthDaysMask();
        if (schedule == Schedule.MONTH_DAYS && monthDays == 0) throw bad("Pick at least one date of the month");
        h.setMonthDaysMask(schedule == Schedule.MONTH_DAYS ? monthDays & 0x7FFFFFFF : 0);

        int times = in.timesPerPeriod() == null ? 1 : in.timesPerPeriod();
        if (schedule == Schedule.TIMES_PER_WEEK) h.setTimesPerPeriod(clamp(times, 1, 7, "times a week"));
        else if (schedule == Schedule.TIMES_PER_MONTH) h.setTimesPerPeriod(clamp(times, 1, 31, "times a month"));
        else if (schedule == Schedule.EVERY_N_DAYS) h.setTimesPerPeriod(clamp(times, 2, 30, "every how many days"));
        else h.setTimesPerPeriod(1);

        if (schedule == Schedule.HOURLY) {
            LocalTime from = time(in.windowFrom(), "start time");
            LocalTime until = time(in.windowUntil(), "end time");
            if (!until.isAfter(from)) throw bad("The end time must be after the start time");
            h.setEveryHours(clamp(in.everyHours(), 1, 12, "every how many hours"));
            h.setWindowFrom(from);
            h.setWindowUntil(until);
        } else {
            h.setEveryHours(null);
            h.setWindowFrom(null);
            h.setWindowUntil(null);
        }

        if (kind == Kind.MONEY) {
            if (in.moneyRule() == null) throw bad("Choose what the money habit checks");
            h.setMoneyRule(in.moneyRule());
            UUID cat = in.categoryId();
            if (cat != null) {
                Category c = categories.findByIdAndUserId(cat, userId).orElseThrow(() -> bad("Category not found"));
                cat = c.getId();
            }
            if (in.moneyRule() == MoneyRule.NO_CATEGORY && cat == null) throw bad("Choose the category to avoid");
            boolean usesCategory = in.moneyRule() == MoneyRule.NO_CATEGORY || in.moneyRule() == MoneyRule.UNDER_AMOUNT;
            h.setCategoryId(usesCategory ? cat : null);
            if (in.moneyRule() == MoneyRule.UNDER_AMOUNT) {
                if (in.amount() == null || in.amount().signum() <= 0) throw bad("Enter the amount to stay under");
                h.setAmount(in.amount().setScale(2, RoundingMode.HALF_UP));
            } else {
                h.setAmount(null);
            }
        } else {
            h.setMoneyRule(null);
            h.setCategoryId(null);
            h.setAmount(null);
        }

        TreeSet<String> times2 = new TreeSet<>();
        for (String r : in.reminders() == null ? List.<String>of() : in.reminders()) {
            times2.add(time(r, "reminder time").format(HH_MM));
        }
        if (times2.size() > MAX_REMINDERS) throw bad("Up to " + MAX_REMINDERS + " reminders per habit");
        h.setReminders(String.join(",", times2));
    }

    private static int clamp(Integer v, int min, int max, String what) {
        if (v == null || v < min || v > max) throw bad("Pick " + what + " between " + min + " and " + max);
        return v;
    }

    private static LocalTime time(String raw, String what) {
        try {
            String t = raw == null ? "" : raw.strip();
            if (t.matches("\\d:\\d\\d")) t = "0" + t; // 7:00 → 07:00
            return LocalTime.parse(t).withSecond(0).withNano(0);
        } catch (DateTimeParseException e) {
            throw bad("The " + what + " should look like 07:30");
        }
    }

    // ---------------------------------------------------------------- views

    private HabitView view(Habit h, LocalDate today, Context ctx) {
        Map<LocalDate, Log> logs = ctx.logs.getOrDefault(h.getId(), Map.of());
        Map<LocalDate, Boolean> money = ctx.money(h);
        Log t = logs.get(today);
        State state = HabitEngine.state(h, today, today, t, money.get(today));
        BigDecimal soFar = null;
        BigDecimal limit = null;
        if (h.getKind() == Kind.MONEY) {
            soFar = ctx.spentFor(h, today);
            limit = h.getMoneyRule() == MoneyRule.UNDER_DAILY_BUDGET ? ctx.dailyBudget(today) : h.getAmount();
        }
        TodayView tv = new TodayView(today, HabitEngine.dueOn(h, today), t == null ? 0 : t.value(), h.dailyTarget(),
            t != null && t.skipped(), state, soFar, limit);
        List<State> last7 = new ArrayList<>();
        for (LocalDate d = today.minusDays(6); !d.isAfter(today); d = d.plusDays(1)) {
            last7.add(HabitEngine.state(h, d, today, logs.get(d), money.get(d)));
        }
        List<String> reminders = h.reminderList();
        return new HabitView(h.getId(), h.getName(), h.getEmoji(), h.getColor(), h.getKind(), h.dailyTarget(),
            h.getSchedule(), h.getWeekdaysMask(), h.getMonthDaysMask(), h.getTimesPerPeriod(), h.getEveryHours(),
            fmt(h.getWindowFrom()), fmt(h.getWindowUntil()), h.getMoneyRule(), h.getCategoryId(), h.getAmount(),
            reminders, h.getStartDate(), h.getSortOrder(), describe(h), tv, HabitEngine.stats(h, today, logs, money), last7);
    }

    private static String fmt(LocalTime t) {
        return t == null ? null : t.format(HH_MM);
    }

    static String describe(Habit h) {
        return switch (h.getSchedule()) {
            case DAILY -> "Every day";
            case WEEKDAYS -> h.getWeekdaysMask() == 127 ? "Every day" : weekdays(h.getWeekdaysMask());
            case TIMES_PER_WEEK -> h.getTimesPerPeriod() == 1 ? "Once a week" : h.getTimesPerPeriod() + " times a week";
            case MONTH_DAYS -> "Monthly on " + monthDays(h.getMonthDaysMask());
            case TIMES_PER_MONTH -> h.getTimesPerPeriod() == 1 ? "Once a month" : h.getTimesPerPeriod() + " times a month";
            case EVERY_N_DAYS -> h.getTimesPerPeriod() == 2 ? "Every other day" : "Every " + h.getTimesPerPeriod() + " days";
            case HOURLY -> "Every " + (h.getEveryHours() == 1 ? "hour" : h.getEveryHours() + " hours")
                + ", " + fmt(h.getWindowFrom()) + "–" + fmt(h.getWindowUntil());
        };
    }

    private static String weekdays(int mask) {
        if (mask == 0b0011111) return "Weekdays";
        if (mask == 0b1100000) return "Weekends";
        String[] names = {"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"};
        List<String> out = new ArrayList<>();
        for (int i = 0; i < 7; i++) if ((mask & (1 << i)) != 0) out.add(names[i]);
        return String.join(" · ", out);
    }

    private static String monthDays(int mask) {
        List<String> out = new ArrayList<>();
        for (int d = 1; d <= 31; d++) if ((mask & (1 << (d - 1))) != 0) out.add(ordinal(d));
        return String.join(", ", out);
    }

    private static String ordinal(int d) {
        String suffix = d % 100 >= 11 && d % 100 <= 13 ? "th" : switch (d % 10) {
            case 1 -> "st";
            case 2 -> "nd";
            case 3 -> "rd";
            default -> "th";
        };
        return d + suffix;
    }

    private String describeMoney(Habit h, Context ctx) {
        String cat = h.getCategoryId() == null ? null : ctx.categoryNames.getOrDefault(h.getCategoryId(), "a category");
        return switch (h.getMoneyRule()) {
            case NO_SPEND -> "no spending at all that day";
            case UNDER_DAILY_BUDGET -> "spend under the daily budget";
            case NO_CATEGORY -> "no spending on " + cat;
            case UNDER_AMOUNT -> "spend under ₹" + h.getAmount().stripTrailingZeros().toPlainString()
                + (cat == null ? " in total" : " on " + cat);
        };
    }

    // ---------------------------------------------------------------- data for one request

    private Context context(UUID userId, List<Habit> list, LocalDate today, ZoneId zone) {
        Context ctx = new Context();
        if (list.isEmpty()) return ctx;
        Set<UUID> ids = list.stream().map(Habit::getId).collect(Collectors.toSet());
        jdbc.query("""
            select l.habit_id, l.day, l.value, l.skipped from habit_logs l join habits h on h.id = l.habit_id
            where h.user_id = ?""", rs -> {
                UUID hid = rs.getObject(1, UUID.class);
                if (!ids.contains(hid)) return;
                ctx.logs.computeIfAbsent(hid, k -> new HashMap<>())
                    .put(rs.getObject(2, LocalDate.class), new Log(rs.getInt(3), rs.getBoolean(4)));
            }, userId);

        List<Habit> moneyHabits = list.stream().filter(h -> h.getKind() == Kind.MONEY).toList();
        if (moneyHabits.isEmpty()) return ctx;
        User user = users.findById(userId).orElseThrow();
        ctx.today = today;
        ctx.budget = user.getMonthlyBudget();
        ctx.cycleStartDay = user.getCycleStartDay();
        LocalDate from = moneyHabits.stream().map(Habit::getStartDate).min(LocalDate::compareTo).orElse(today);
        if (from.isBefore(today.minusYears(3))) from = today.minusYears(3);
        ctx.moneyFrom = from;
        Set<UUID> spending = new HashSet<>();
        for (Category c : categories.findByUserId(userId)) {
            ctx.categoryNames.put(c.getId(), c.getName());
            if (c.getType().countsAsSpending()) spending.add(c.getId());
        }
        for (Transaction t : transactions.findInRange(userId, from.atStartOfDay(zone).toInstant(),
                today.plusDays(1).atStartOfDay(zone).toInstant(), null)) {
            if (!spending.contains(t.getCategoryId())) continue;
            LocalDate d = t.getOccurredAt().atZone(zone).toLocalDate();
            ctx.net.merge(d, t.getAmount(), BigDecimal::add);
            ctx.netByCat.computeIfAbsent(d, k -> new HashMap<>()).merge(t.getCategoryId(), t.getAmount(), BigDecimal::add);
            if (t.getAmount().signum() > 0) ctx.spentCats.computeIfAbsent(d, k -> new HashSet<>()).add(t.getCategoryId());
        }
        return ctx;
    }

    /** Logs and per-day spending for the habits in one request. */
    private static final class Context {
        final Map<UUID, Map<LocalDate, Log>> logs = new HashMap<>();
        final Map<LocalDate, BigDecimal> net = new HashMap<>();
        final Map<LocalDate, Map<UUID, BigDecimal>> netByCat = new HashMap<>();
        final Map<LocalDate, Set<UUID>> spentCats = new HashMap<>();
        final Map<UUID, String> categoryNames = new HashMap<>();
        final Map<UUID, Map<LocalDate, Boolean>> moneyCache = new HashMap<>();
        LocalDate today;
        LocalDate moneyFrom;
        BigDecimal budget;
        int cycleStartDay = 1;

        Map<LocalDate, Boolean> money(Habit h) {
            if (h.getKind() != Kind.MONEY || moneyFrom == null) return Map.of();
            return moneyCache.computeIfAbsent(h.getId(), k -> {
                Map<LocalDate, Boolean> out = new HashMap<>();
                LocalDate from = h.getStartDate().isBefore(moneyFrom) ? moneyFrom : h.getStartDate();
                for (LocalDate d = from; !d.isAfter(today); d = d.plusDays(1)) out.put(d, check(h, d));
                return out;
            });
        }

        Boolean check(Habit h, LocalDate d) {
            return switch (h.getMoneyRule()) {
                case NO_SPEND -> spentCats.getOrDefault(d, Set.of()).isEmpty();
                case NO_CATEGORY -> h.getCategoryId() == null ? null
                    : !spentCats.getOrDefault(d, Set.of()).contains(h.getCategoryId());
                case UNDER_DAILY_BUDGET -> {
                    BigDecimal limit = dailyBudget(d);
                    yield limit == null ? null : spentFor(h, d).compareTo(limit) <= 0;
                }
                case UNDER_AMOUNT -> h.getAmount() == null ? null : spentFor(h, d).compareTo(h.getAmount()) <= 0;
            };
        }

        BigDecimal spentFor(Habit h, LocalDate d) {
            if (h.getCategoryId() != null) {
                return netByCat.getOrDefault(d, Map.of()).getOrDefault(h.getCategoryId(), BigDecimal.ZERO);
            }
            return net.getOrDefault(d, BigDecimal.ZERO);
        }

        /** The monthly budget spread evenly over the days of that budget month. */
        BigDecimal dailyBudget(LocalDate d) {
            if (budget == null || budget.signum() <= 0) return null;
            long days = Period.containing(d, Period.Kind.MONTH, cycleStartDay).days();
            return budget.divide(BigDecimal.valueOf(days), 0, RoundingMode.DOWN);
        }
    }

    // ---------------------------------------------------------------- helpers

    private Habit get(UUID userId, UUID id) {
        return habits.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Habit not found"));
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
