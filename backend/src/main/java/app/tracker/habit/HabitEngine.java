package app.tracker.habit;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import app.tracker.habit.Habit.Kind;
import app.tracker.habit.Habit.Schedule;

/**
 * Pure habit maths: which days are due, what state each day is in, streaks and month %.
 * Per-day habits (daily, weekdays, month dates, hourly) streak in days; "X times a week / month"
 * habits streak in weeks / months. Skipped days never break a streak, and today only counts
 * once it's done (an unfinished today is still open, not a miss).
 */
public final class HabitEngine {

    public enum State { DONE, PARTIAL, MISSED, SKIPPED, NOT_DUE, OPEN, PENDING, FUTURE, BEFORE_START }

    public record Log(int value, boolean skipped) {}

    public record Stats(int currentStreak, int bestStreak, String streakUnit,
                        Integer periodDone, Integer periodTarget, Integer monthPercent) {}

    private HabitEngine() {}

    /** Reminder / tick slots of an hourly habit: from, from + N h, ... up to until. */
    public static List<LocalTime> slots(LocalTime from, LocalTime until, Integer everyHours) {
        List<LocalTime> out = new ArrayList<>();
        if (from == null || until == null || everyHours == null || everyHours < 1) return out;
        LocalTime t = from;
        while (!t.isAfter(until) && out.size() < 24) {
            out.add(t);
            LocalTime next = t.plusHours(everyHours);
            if (!next.isAfter(t)) break; // went past midnight
            t = next;
        }
        return out;
    }

    public static boolean perPeriod(Habit h) {
        return h.getSchedule() == Schedule.TIMES_PER_WEEK || h.getSchedule() == Schedule.TIMES_PER_MONTH;
    }

    /** Per-day habits: is this day one of its days? "X times a" habits can be done on any day. */
    public static boolean dueOn(Habit h, LocalDate d) {
        return switch (h.getSchedule()) {
            case DAILY, HOURLY, TIMES_PER_WEEK, TIMES_PER_MONTH -> true;
            case WEEKDAYS -> (h.getWeekdaysMask() & (1 << (d.getDayOfWeek().getValue() - 1))) != 0;
            case MONTH_DAYS -> monthDayDue(h.getMonthDaysMask(), d);
            case EVERY_N_DAYS -> Math.floorMod(d.toEpochDay() - h.getStartDate().toEpochDay(), Math.max(1, h.getTimesPerPeriod())) == 0;
        };
    }

    /** A habit on the 31st still happens in shorter months: on their last day. */
    static boolean monthDayDue(int mask, LocalDate d) {
        if ((mask & (1 << (d.getDayOfMonth() - 1))) != 0) return true;
        if (d.getDayOfMonth() != d.lengthOfMonth()) return false;
        for (int day = d.lengthOfMonth() + 1; day <= 31; day++) {
            if ((mask & (1 << (day - 1))) != 0) return true;
        }
        return false;
    }

    public static boolean done(Habit h, Log log, Boolean money) {
        if (h.getKind() == Kind.MONEY) return Boolean.TRUE.equals(money);
        return log != null && log.value() >= h.dailyTarget();
    }

    public static State state(Habit h, LocalDate d, LocalDate today, Log log, Boolean money) {
        if (d.isBefore(h.getStartDate())) return State.BEFORE_START;
        if (d.isAfter(today)) return State.FUTURE;
        if (!dueOn(h, d)) return State.NOT_DUE;
        if (log != null && log.skipped()) return State.SKIPPED;
        if (done(h, log, money)) return State.DONE;
        if (h.getKind() == Kind.MONEY && Boolean.FALSE.equals(money) && !perPeriod(h)) return State.MISSED;
        if (d.equals(today)) return State.PENDING;
        if (perPeriod(h)) return State.OPEN;
        return log != null && log.value() > 0 ? State.PARTIAL : State.MISSED;
    }

    public static Stats stats(Habit h, LocalDate today, Map<LocalDate, Log> logs, Map<LocalDate, Boolean> money) {
        return perPeriod(h) ? periodStats(h, today, logs, money) : dayStats(h, today, logs, money);
    }

    // ---------------------------------------------------------------- per-day habits

    private static Stats dayStats(Habit h, LocalDate today, Map<LocalDate, Log> logs, Map<LocalDate, Boolean> money) {
        LocalDate start = h.getStartDate();
        int current = 0;
        State t = state(h, today, today, logs.get(today), money.get(today));
        if (t == State.DONE) current = 1;
        if (t != State.MISSED) {
            for (LocalDate d = today.minusDays(1); !d.isBefore(start); d = d.minusDays(1)) {
                State s = state(h, d, today, logs.get(d), money.get(d));
                if (s == State.NOT_DUE || s == State.SKIPPED) continue;
                if (s != State.DONE) break;
                current++;
            }
        }

        int best = 0;
        int run = 0;
        for (LocalDate d = start; !d.isAfter(today); d = d.plusDays(1)) {
            State s = state(h, d, today, logs.get(d), money.get(d));
            switch (s) {
                case DONE -> best = Math.max(best, ++run);
                case NOT_DUE, SKIPPED, PENDING -> { }
                default -> run = 0;
            }
        }

        int due = 0;
        int done = 0;
        LocalDate from = later(today.withDayOfMonth(1), start);
        for (LocalDate d = from; !d.isAfter(today); d = d.plusDays(1)) {
            State s = state(h, d, today, logs.get(d), money.get(d));
            if (s == State.DONE) done++;
            if (s == State.DONE || s == State.MISSED || s == State.PARTIAL) due++;
        }
        Integer percent = due == 0 ? null : Math.round(done * 100f / due);
        return new Stats(current, best, "days", null, null, percent);
    }

    // ---------------------------------------------------------------- "X times a week / month"

    private record Range(LocalDate start, LocalDate end) {} // [start, end)

    private static Range periodOf(Habit h, LocalDate d) {
        if (h.getSchedule() == Schedule.TIMES_PER_WEEK) {
            LocalDate s = d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            return new Range(s, s.plusWeeks(1));
        }
        LocalDate s = d.withDayOfMonth(1);
        return new Range(s, s.plusMonths(1));
    }

    /** 1 = target reached, 0 = every planned time skipped (neutral), -1 = not reached. */
    private static int outcome(Habit h, Range p, LocalDate today, Map<LocalDate, Log> logs, Map<LocalDate, Boolean> money) {
        int done = 0;
        int skips = 0;
        for (LocalDate d = later(p.start(), h.getStartDate()); d.isBefore(p.end()) && !d.isAfter(today); d = d.plusDays(1)) {
            State s = state(h, d, today, logs.get(d), money.get(d));
            if (s == State.DONE) done++;
            if (s == State.SKIPPED) skips++;
        }
        int required = Math.max(0, h.getTimesPerPeriod() - skips);
        if (required == 0) return 0;
        return done >= required ? 1 : -1;
    }

    private static Stats periodStats(Habit h, LocalDate today, Map<LocalDate, Log> logs, Map<LocalDate, Boolean> money) {
        LocalDate start = h.getStartDate();
        Range now = periodOf(h, today);
        int current = outcome(h, now, today, logs, money) == 1 ? 1 : 0;
        for (Range p = periodOf(h, now.start().minusDays(1)); p.end().isAfter(start); p = periodOf(h, p.start().minusDays(1))) {
            int o = outcome(h, p, today, logs, money);
            if (o == 0) continue;
            if (o < 0) break;
            current++;
        }

        int best = 0;
        int run = 0;
        for (Range p = periodOf(h, start); !p.start().isAfter(today); p = periodOf(h, p.end())) {
            int o = outcome(h, p, today, logs, money);
            boolean unfinished = p.equals(now);
            if (o == 1) best = Math.max(best, ++run);
            else if (o < 0 && !unfinished) run = 0;
        }

        int periodDone = 0;
        for (LocalDate d = later(now.start(), start); d.isBefore(now.end()) && !d.isAfter(today); d = d.plusDays(1)) {
            if (state(h, d, today, logs.get(d), money.get(d)) == State.DONE) periodDone++;
        }

        int monthDone = 0;
        for (LocalDate d = later(today.withDayOfMonth(1), start); !d.isAfter(today); d = d.plusDays(1)) {
            if (state(h, d, today, logs.get(d), money.get(d)) == State.DONE) monthDone++;
        }
        int monthTarget = h.getSchedule() == Schedule.TIMES_PER_MONTH
            ? h.getTimesPerPeriod()
            : Math.max(1, Math.round(h.getTimesPerPeriod() * today.lengthOfMonth() / 7f));
        int percent = Math.min(100, Math.round(monthDone * 100f / monthTarget));
        String unit = h.getSchedule() == Schedule.TIMES_PER_WEEK ? "weeks" : "months";
        return new Stats(current, best, unit, periodDone, h.getTimesPerPeriod(), percent);
    }

    private static LocalDate later(LocalDate a, LocalDate b) {
        return a.isAfter(b) ? a : b;
    }
}
