package app.tracker.backup;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import app.tracker.backup.BackupController.Backup;
import app.tracker.backup.BackupController.BackupCategory;
import app.tracker.backup.BackupController.BackupEntry;
import app.tracker.backup.BackupController.BackupHabit;
import app.tracker.backup.BackupController.BackupHabitLog;
import app.tracker.backup.BackupController.Profile;
import app.tracker.backup.BackupController.RestoreResult;
import app.tracker.category.Category;
import app.tracker.category.CategoryRepository;
import app.tracker.category.CategoryType;
import app.tracker.habit.Habit;
import app.tracker.habit.HabitController.HabitInput;
import app.tracker.habit.HabitService;
import app.tracker.transaction.Transaction;
import app.tracker.transaction.TransactionRepository;
import app.tracker.user.User;
import app.tracker.user.UserRepository;

@Service
@Transactional
public class BackupService {

    private static final List<String> THEMES = List.of("dark", "light", "auto");

    private final UserRepository users;
    private final CategoryRepository categories;
    private final TransactionRepository transactions;
    private final HabitService habits;

    public BackupService(UserRepository users, CategoryRepository categories, TransactionRepository transactions,
                         HabitService habits) {
        this.habits = habits;
        this.users = users;
        this.categories = categories;
        this.transactions = transactions;
    }

    @Transactional(readOnly = true)
    public Backup create(UUID userId) {
        User me = users.findById(userId).orElseThrow();
        Profile profile = new Profile(me.getMonthlyBudget(), me.getCycleStartDay(), me.getTheme(), me.getAccent());
        List<BackupCategory> cats = categories.findByUserId(userId).stream()
            .map(c -> new BackupCategory(c.getId(), c.getName(), c.getEmoji(), c.getColor(), c.getType(),
                c.getMonthlyLimit(), c.getDefaultTag(), c.getSortOrder(), c.isArchived()))
            .toList();
        List<BackupEntry> entries = transactions.findAllForExport(userId).stream()
            .map(t -> new BackupEntry(t.getCategoryId(), t.getAmount(), t.getOccurredAt(), t.getNote(), t.getTag(), t.getSource()))
            .toList();
        List<BackupHabit> habitList = habits.allForBackup(userId).stream()
            .map(h -> new BackupHabit(h.getId(), new HabitInput(h.getName(), h.getEmoji(), h.getColor(), h.getKind(),
                h.getTarget(), h.getSchedule(), h.getWeekdaysMask(), h.getMonthDaysMask(), h.getTimesPerPeriod(),
                h.getEveryHours(), time(h.getWindowFrom()), time(h.getWindowUntil()), h.getMoneyRule(), h.getCategoryId(),
                h.getAmount(), h.reminderList()), h.getStartDate(), h.getSortOrder()))
            .toList();
        List<BackupHabitLog> logs = habits.logsForBackup(userId).stream()
            .map(l -> new BackupHabitLog(l.habitId(), l.day(), l.value(), l.skipped())).toList();
        return new Backup(BackupController.FORMAT, 1, Instant.now(), profile, cats, entries, habitList, logs);
    }

    public RestoreResult restore(UUID userId, Backup backup) {
        if (!BackupController.FORMAT.equals(backup.format()) || backup.version() != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This isn't a Daywise backup file");
        }
        User me = users.findById(userId).orElseThrow();

        // Categories: same name (any case) → reuse yours; otherwise add it.
        List<Category> mine = new ArrayList<>(categories.findByUserId(userId));
        int nextOrder = mine.stream().mapToInt(Category::getSortOrder).max().orElse(-1) + 1;
        Map<UUID, UUID> categoryFor = new HashMap<>();
        int created = 0;
        for (BackupCategory bc : backup.categories()) {
            String key = bc.name().trim().toLowerCase(Locale.ROOT);
            Category same = mine.stream()
                .filter(c -> c.getName().toLowerCase(Locale.ROOT).equals(key) && (!c.isArchived() || bc.archived()))
                .findFirst().orElse(null);
            if (same == null) {
                same = new Category(userId, bc.name().trim(), bc.emoji(), bc.color().toUpperCase(Locale.ROOT),
                    bc.type() == null ? CategoryType.EXPENSE : bc.type(), bc.archived() ? bc.sortOrder() : nextOrder++);
                same.setMonthlyLimit(bc.monthlyLimit());
                same.setDefaultTag(bc.defaultTag());
                same.setArchived(bc.archived());
                categories.save(same);
                mine.add(same);
                created++;
            }
            categoryFor.put(bc.id(), same.getId());
        }

        // Entries: anything already here (same time, amount, category and note) is skipped,
        // so restoring the same file twice changes nothing.
        Map<String, Integer> existing = new HashMap<>();
        for (Transaction t : transactions.findAllForExport(userId)) {
            existing.merge(key(t.getOccurredAt(), t.getAmount(), t.getCategoryId(), t.getNote()), 1, Integer::sum);
        }
        List<Transaction> toSave = new ArrayList<>();
        int skipped = 0;
        for (BackupEntry e : backup.entries()) {
            UUID categoryId = categoryFor.get(e.categoryId());
            if (categoryId == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The backup file is damaged (an entry has no category)");
            }
            String note = e.note() == null || e.note().isBlank() ? null : e.note().trim();
            String k = key(e.occurredAt(), e.amount(), categoryId, note);
            int seen = existing.getOrDefault(k, 0);
            if (seen > 0) {
                existing.put(k, seen - 1);
                skipped++;
                continue;
            }
            Transaction t = new Transaction(userId, categoryId, e.amount(), e.occurredAt(), null);
            t.setNote(note);
            t.setTag(e.amount().signum() > 0 ? e.tag() : null);
            t.setSource(e.source() == null ? Transaction.Source.MANUAL : e.source());
            toSave.add(t);
        }
        transactions.saveAll(toSave);

        // Settings come back too (the name stays as it is on this account).
        Profile p = backup.profile();
        if (p != null) {
            if (p.monthlyBudget() != null) me.setMonthlyBudget(p.monthlyBudget());
            if (p.cycleStartDay() != null) me.setCycleStartDay(p.cycleStartDay());
            if (p.theme() != null && THEMES.contains(p.theme())) me.setTheme(p.theme());
            if (p.accent() != null && List.of("lime", "lavender").contains(p.accent())) me.setAccent(p.accent());
        }
        // Habits: same name (any case) → keep yours; otherwise add it. Days already logged here win.
        int habitsCreated = 0;
        int daysRestored = 0;
        if (backup.habits() != null) {
            List<Habit> myHabits = new ArrayList<>(habits.allForBackup(userId));
            int habitOrder = myHabits.stream().mapToInt(Habit::getSortOrder).max().orElse(-1) + 1;
            Map<UUID, UUID> habitFor = new HashMap<>();
            for (BackupHabit bh : backup.habits()) {
                String key = bh.habit().name().trim().toLowerCase(Locale.ROOT);
                Habit same = myHabits.stream().filter(h -> h.getName().toLowerCase(Locale.ROOT).equals(key)).findFirst().orElse(null);
                if (same == null) {
                    HabitInput in = bh.habit();
                    UUID cat = in.categoryId() == null ? null : categoryFor.get(in.categoryId());
                    in = new HabitInput(in.name(), in.emoji(), in.color(), in.kind(), in.target(), in.schedule(),
                        in.weekdaysMask(), in.monthDaysMask(), in.timesPerPeriod(), in.everyHours(), in.windowFrom(),
                        in.windowUntil(), in.moneyRule(), cat, in.amount(), in.reminders());
                    same = new Habit(userId, bh.startDate() == null ? LocalDate.now() : bh.startDate(), habitOrder++);
                    habits.apply(userId, same, in);
                    habits.saveRestored(same);
                    myHabits.add(same);
                    habitsCreated++;
                }
                habitFor.put(bh.id(), same.getId());
            }
            for (BackupHabitLog l : backup.habitLogs() == null ? List.<BackupHabitLog>of() : backup.habitLogs()) {
                UUID hid = habitFor.get(l.habitId());
                if (hid != null && habits.restoreLog(hid, l.day(), l.value(), l.skipped())) daysRestored++;
            }
        }
        return new RestoreResult(toSave.size(), skipped, created, habitsCreated, daysRestored);
    }

    private static String time(java.time.LocalTime t) {
        return t == null ? null : t.toString();
    }

    private static String key(Instant at, BigDecimal amount, UUID categoryId, String note) {
        return at.toEpochMilli() + "|" + amount.stripTrailingZeros().toPlainString() + "|" + categoryId + "|"
            + Objects.requireNonNullElse(note, "").trim();
    }
}
