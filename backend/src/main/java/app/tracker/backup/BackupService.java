package app.tracker.backup;

import java.math.BigDecimal;
import java.time.Instant;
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
import app.tracker.backup.BackupController.Profile;
import app.tracker.backup.BackupController.RestoreResult;
import app.tracker.category.Category;
import app.tracker.category.CategoryRepository;
import app.tracker.category.CategoryType;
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

    public BackupService(UserRepository users, CategoryRepository categories, TransactionRepository transactions) {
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
        return new Backup(BackupController.FORMAT, 1, Instant.now(), profile, cats, entries);
    }

    public RestoreResult restore(UUID userId, Backup backup) {
        if (!BackupController.FORMAT.equals(backup.format()) || backup.version() != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This isn't a Tracker backup file");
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
        return new RestoreResult(toSave.size(), skipped, created);
    }

    private static String key(Instant at, BigDecimal amount, UUID categoryId, String note) {
        return at.toEpochMilli() + "|" + amount.stripTrailingZeros().toPlainString() + "|" + categoryId + "|"
            + Objects.requireNonNullElse(note, "").trim();
    }
}
