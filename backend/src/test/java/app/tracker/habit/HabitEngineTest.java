package app.tracker.habit;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import app.tracker.habit.Habit.Kind;
import app.tracker.habit.Habit.Schedule;
import app.tracker.habit.HabitEngine.Log;
import app.tracker.habit.HabitEngine.State;
import app.tracker.habit.HabitEngine.Stats;

class HabitEngineTest {

    static final LocalDate TODAY = LocalDate.of(2026, 12, 16);

    static Habit habit(Kind kind, Schedule schedule, LocalDate start) {
        Habit h = new Habit(UUID.randomUUID(), start, 0);
        h.setName("Test");
        h.setKind(kind);
        h.setSchedule(schedule);
        return h;
    }

    static Map<LocalDate, Log> done(LocalDate... days) {
        Map<LocalDate, Log> m = new HashMap<>();
        for (LocalDate d : days) m.put(d, new Log(1, false));
        return m;
    }

    @Test
    void dailyStreakCountsBackFromYesterdayWhileTodayIsOpen() {
        Habit h = habit(Kind.CHECK, Schedule.DAILY, TODAY.minusDays(5));
        Map<LocalDate, Log> logs = done(TODAY.minusDays(5), TODAY.minusDays(4), TODAY.minusDays(3), TODAY.minusDays(1));
        Stats s = HabitEngine.stats(h, TODAY, logs, Map.of());
        assertThat(s.currentStreak()).isEqualTo(1);
        assertThat(s.bestStreak()).isEqualTo(3);
        assertThat(HabitEngine.state(h, TODAY, TODAY, null, null)).isEqualTo(State.PENDING);
        assertThat(HabitEngine.state(h, TODAY.minusDays(2), TODAY, null, null)).isEqualTo(State.MISSED);
    }

    @Test
    void skippedDaysDontBreakAStreak() {
        Habit h = habit(Kind.CHECK, Schedule.DAILY, TODAY.minusDays(5));
        Map<LocalDate, Log> logs = done(TODAY.minusDays(5), TODAY.minusDays(4), TODAY.minusDays(3), TODAY.minusDays(1), TODAY);
        logs.put(TODAY.minusDays(2), new Log(0, true));
        Stats s = HabitEngine.stats(h, TODAY, logs, Map.of());
        assertThat(s.currentStreak()).isEqualTo(5);
        assertThat(s.bestStreak()).isEqualTo(5);
        assertThat(s.monthPercent()).isEqualTo(100);
    }

    @Test
    void countHabitsNeedTheirTarget() {
        Habit h = habit(Kind.COUNT, Schedule.DAILY, TODAY.minusDays(1));
        h.setTarget(8);
        Map<LocalDate, Log> logs = new HashMap<>();
        logs.put(TODAY.minusDays(1), new Log(5, false));
        logs.put(TODAY, new Log(8, false));
        assertThat(HabitEngine.state(h, TODAY.minusDays(1), TODAY, logs.get(TODAY.minusDays(1)), null)).isEqualTo(State.PARTIAL);
        assertThat(HabitEngine.stats(h, TODAY, logs, Map.of()).currentStreak()).isEqualTo(1);
    }

    @Test
    void chosenWeekdaysIgnoreOtherDays() {
        Habit h = habit(Kind.CHECK, Schedule.WEEKDAYS, TODAY.minusDays(14));
        h.setWeekdaysMask(0b0010101); // Mon, Wed, Fri
        Map<LocalDate, Log> logs = new HashMap<>();
        for (LocalDate d = TODAY.minusDays(14); d.isBefore(TODAY); d = d.plusDays(1)) {
            if (HabitEngine.dueOn(h, d)) logs.put(d, new Log(1, false));
        }
        Stats s = HabitEngine.stats(h, TODAY, logs, Map.of());
        assertThat(s.currentStreak()).isEqualTo(logs.size());
        LocalDate tuesday = TODAY.with(TemporalAdjusters.previous(DayOfWeek.TUESDAY));
        assertThat(HabitEngine.state(h, tuesday, TODAY, null, null)).isEqualTo(State.NOT_DUE);
    }

    @Test
    void timesAWeekStreaksInWeeks() {
        LocalDate monday = TODAY.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Habit h = habit(Kind.CHECK, Schedule.TIMES_PER_WEEK, monday.minusWeeks(2));
        h.setTimesPerPeriod(2);
        Map<LocalDate, Log> logs = done(monday.minusWeeks(2), monday.minusWeeks(2).plusDays(3),
            monday.minusWeeks(1).plusDays(1), monday.minusWeeks(1).plusDays(2), monday);
        Stats s = HabitEngine.stats(h, TODAY, logs, Map.of());
        assertThat(s.streakUnit()).isEqualTo("weeks");
        assertThat(s.currentStreak()).isEqualTo(2); // this week isn't finished yet
        assertThat(s.periodDone()).isEqualTo(1);
        assertThat(s.periodTarget()).isEqualTo(2);
        assertThat(HabitEngine.state(h, monday.minusWeeks(1), TODAY, null, null)).isEqualTo(State.OPEN);
    }

    @Test
    void timesAMonthStreaksInMonths() {
        Habit h = habit(Kind.CHECK, Schedule.TIMES_PER_MONTH, LocalDate.of(2026, 10, 1));
        h.setTimesPerPeriod(1);
        Map<LocalDate, Log> logs = done(LocalDate.of(2026, 10, 9), LocalDate.of(2026, 11, 20), LocalDate.of(2026, 12, 2));
        Stats s = HabitEngine.stats(h, TODAY, logs, Map.of());
        assertThat(s.streakUnit()).isEqualTo("months");
        assertThat(s.currentStreak()).isEqualTo(3);
        assertThat(s.monthPercent()).isEqualTo(100);
    }

    @Test
    void monthlyOnThe31stHappensOnTheLastDayOfShortMonths() {
        Habit h = habit(Kind.CHECK, Schedule.MONTH_DAYS, LocalDate.of(2026, 1, 1));
        h.setMonthDaysMask(1 << 30);
        assertThat(HabitEngine.dueOn(h, LocalDate.of(2026, 11, 30))).isTrue();
        assertThat(HabitEngine.dueOn(h, LocalDate.of(2026, 12, 30))).isFalse();
        assertThat(HabitEngine.dueOn(h, LocalDate.of(2026, 12, 31))).isTrue();
        assertThat(HabitEngine.dueOn(h, LocalDate.of(2026, 2, 28))).isTrue();
    }

    @Test
    void hourlySlotsFillTheWindow() {
        assertThat(HabitEngine.slots(LocalTime.of(8, 0), LocalTime.of(22, 0), 2)).hasSize(8);
        assertThat(HabitEngine.slots(LocalTime.of(9, 0), LocalTime.of(17, 30), 1)).hasSize(9);
        Habit h = habit(Kind.COUNT, Schedule.HOURLY, TODAY);
        h.setEveryHours(2);
        h.setWindowFrom(LocalTime.of(8, 0));
        h.setWindowUntil(LocalTime.of(22, 0));
        assertThat(h.dailyTarget()).isEqualTo(8);
    }

    @Test
    void aBrokenMoneyHabitTodayEndsTheStreak() {
        Habit h = habit(Kind.MONEY, Schedule.DAILY, TODAY.minusDays(3));
        Map<LocalDate, Boolean> money = new HashMap<>();
        money.put(TODAY.minusDays(3), true);
        money.put(TODAY.minusDays(2), true);
        money.put(TODAY.minusDays(1), true);
        money.put(TODAY, true);
        assertThat(HabitEngine.stats(h, TODAY, Map.of(), money).currentStreak()).isEqualTo(4);
        money.put(TODAY, false);
        assertThat(HabitEngine.state(h, TODAY, TODAY, null, false)).isEqualTo(State.MISSED);
        assertThat(HabitEngine.stats(h, TODAY, Map.of(), money).currentStreak()).isZero();
        assertThat(HabitEngine.stats(h, TODAY, Map.of(), money).bestStreak()).isEqualTo(3);
    }

    @Test
    void everyOtherDayCountsFromTheStart() {
        Habit h = habit(Kind.CHECK, Schedule.EVERY_N_DAYS, TODAY.minusDays(6));
        h.setTimesPerPeriod(2);
        assertThat(HabitEngine.dueOn(h, TODAY.minusDays(6))).isTrue();
        assertThat(HabitEngine.dueOn(h, TODAY.minusDays(5))).isFalse();
        assertThat(HabitEngine.dueOn(h, TODAY)).isTrue();
        Map<LocalDate, Log> logs = done(TODAY.minusDays(6), TODAY.minusDays(4), TODAY.minusDays(2));
        Stats s = HabitEngine.stats(h, TODAY, logs, Map.of());
        assertThat(s.currentStreak()).isEqualTo(3); // today is still open
        assertThat(HabitEngine.state(h, TODAY.minusDays(1), TODAY, null, null)).isEqualTo(State.NOT_DUE);
    }
}
