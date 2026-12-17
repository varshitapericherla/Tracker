package app.tracker.habit;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "habits")
public class Habit {

    public enum Kind { CHECK, COUNT, MONEY }

    /** EVERY_N_DAYS uses timesPerPeriod as N (2 = every other day), counted from startDate. */
    public enum Schedule { DAILY, WEEKDAYS, TIMES_PER_WEEK, MONTH_DAYS, TIMES_PER_MONTH, HOURLY, EVERY_N_DAYS }

    public enum MoneyRule { NO_SPEND, UNDER_DAILY_BUDGET, NO_CATEGORY, UNDER_AMOUNT }

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String emoji;

    @Column(nullable = false)
    private String color;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Kind kind;

    @Column(nullable = false)
    private int target = 1;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Schedule schedule;

    @Column(nullable = false)
    private int weekdaysMask = 127;

    @Column(nullable = false)
    private int monthDaysMask;

    @Column(nullable = false)
    private int timesPerPeriod = 1;

    private Integer everyHours;
    private LocalTime windowFrom;
    private LocalTime windowUntil;

    @Enumerated(EnumType.STRING)
    private MoneyRule moneyRule;

    private UUID categoryId;

    @Column(precision = 14, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false)
    private String reminders = "";

    @Column(nullable = false)
    private LocalDate startDate;

    @Column(nullable = false)
    private int sortOrder;

    @Column(nullable = false)
    private boolean archived;

    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected Habit() {}

    public Habit(UUID userId, LocalDate startDate, int sortOrder) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.startDate = startDate;
        this.sortOrder = sortOrder;
    }

    /** What a day needs: the target, or for hourly habits the number of slots in the window. */
    public int dailyTarget() {
        if (kind == Kind.CHECK || kind == Kind.MONEY) return 1;
        if (schedule == Schedule.HOURLY) return HabitEngine.slots(windowFrom, windowUntil, everyHours).size();
        return target;
    }

    public List<String> reminderList() {
        return reminders.isBlank() ? List.of() : Arrays.asList(reminders.split(","));
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getEmoji() { return emoji; }
    public void setEmoji(String emoji) { this.emoji = emoji; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public Kind getKind() { return kind; }
    public void setKind(Kind kind) { this.kind = kind; }
    public int getTarget() { return target; }
    public void setTarget(int target) { this.target = target; }
    public Schedule getSchedule() { return schedule; }
    public void setSchedule(Schedule schedule) { this.schedule = schedule; }
    public int getWeekdaysMask() { return weekdaysMask; }
    public void setWeekdaysMask(int weekdaysMask) { this.weekdaysMask = weekdaysMask; }
    public int getMonthDaysMask() { return monthDaysMask; }
    public void setMonthDaysMask(int monthDaysMask) { this.monthDaysMask = monthDaysMask; }
    public int getTimesPerPeriod() { return timesPerPeriod; }
    public void setTimesPerPeriod(int timesPerPeriod) { this.timesPerPeriod = timesPerPeriod; }
    public Integer getEveryHours() { return everyHours; }
    public void setEveryHours(Integer everyHours) { this.everyHours = everyHours; }
    public LocalTime getWindowFrom() { return windowFrom; }
    public void setWindowFrom(LocalTime windowFrom) { this.windowFrom = windowFrom; }
    public LocalTime getWindowUntil() { return windowUntil; }
    public void setWindowUntil(LocalTime windowUntil) { this.windowUntil = windowUntil; }
    public MoneyRule getMoneyRule() { return moneyRule; }
    public void setMoneyRule(MoneyRule moneyRule) { this.moneyRule = moneyRule; }
    public UUID getCategoryId() { return categoryId; }
    public void setCategoryId(UUID categoryId) { this.categoryId = categoryId; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public String getReminders() { return reminders; }
    public void setReminders(String reminders) { this.reminders = reminders; }
    public LocalDate getStartDate() { return startDate; }
    public void setStartDate(LocalDate startDate) { this.startDate = startDate; }
    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
    public boolean isArchived() { return archived; }
    public void setArchived(boolean archived) { this.archived = archived; }
    public Instant getCreatedAt() { return createdAt; }
}
