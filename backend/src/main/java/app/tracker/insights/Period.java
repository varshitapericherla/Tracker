package app.tracker.insights;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;

/** A [start, end) date range. Months follow the user's budget cycle start day. */
public record Period(LocalDate start, LocalDate end) {

    public enum Kind { WEEK, MONTH, YEAR }

    public static Period containing(LocalDate date, Kind kind, int cycleStartDay) {
        return switch (kind) {
            case WEEK -> {
                LocalDate s = date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                yield new Period(s, s.plusWeeks(1));
            }
            case MONTH -> {
                LocalDate s = date.getDayOfMonth() >= cycleStartDay
                    ? date.withDayOfMonth(cycleStartDay)
                    : date.minusMonths(1).withDayOfMonth(cycleStartDay);
                yield new Period(s, s.plusMonths(1));
            }
            case YEAR -> {
                LocalDate s = date.withDayOfYear(1);
                yield new Period(s, s.plusYears(1));
            }
        };
    }

    public Period previous(Kind kind) {
        return switch (kind) {
            case WEEK -> new Period(start.minusWeeks(1), start);
            case MONTH -> new Period(start.minusMonths(1), start);
            case YEAR -> new Period(start.minusYears(1), start);
        };
    }

    public long days() {
        return end.toEpochDay() - start.toEpochDay();
    }
}
