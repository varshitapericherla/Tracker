package app.tracker.insights;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import app.tracker.category.Category;
import app.tracker.category.CategoryRepository;
import app.tracker.category.CategoryType;
import app.tracker.category.Tag;
import app.tracker.insights.InsightsController.CategorySpend;
import app.tracker.insights.InsightsController.Insights;
import app.tracker.transaction.Transaction;
import app.tracker.transaction.TransactionRepository;
import app.tracker.user.User;
import app.tracker.user.UserRepository;

/**
 * Turns raw entries into the numbers on the Insights screen.
 * Spending is every entry in a spending category, refunds included. "Owe me" counts net
 * (lent minus paid back); its all-time balance is also shown on its own.
 */
@Service
@Transactional(readOnly = true)
public class InsightsService {

    private final UserRepository users;
    private final CategoryRepository categories;
    private final TransactionRepository transactions;

    public InsightsService(UserRepository users, CategoryRepository categories, TransactionRepository transactions) {
        this.users = users;
        this.categories = categories;
        this.transactions = transactions;
    }

    public Insights compute(UUID userId, Period.Kind kind, LocalDate date, ZoneId zone) {
        User user = users.findById(userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account not found"));
        List<Category> cats = categories.findByUserIdAndArchivedFalseOrderBySortOrderAscNameAsc(userId);
        Set<UUID> expenseIds = cats.stream().filter(c -> c.getType().countsAsSpending())
            .map(Category::getId).collect(Collectors.toSet());

        Period period = Period.containing(date, kind, user.getCycleStartDay());
        List<Transaction> inPeriod = transactions.findInRange(userId, at(period.start(), zone), at(period.end(), zone), null);

        // Spending per category (refunds reduce it) and the Need/Want/Growth/Invest split.
        Map<UUID, BigDecimal> spentByCat = new HashMap<>();
        Map<UUID, Integer> countByCat = new HashMap<>();
        Map<Tag, BigDecimal> byTag = new EnumMap<>(Tag.class);
        for (Tag t : Tag.values()) byTag.put(t, BigDecimal.ZERO);
        BigDecimal untagged = BigDecimal.ZERO;
        BigDecimal received = BigDecimal.ZERO;

        for (Transaction t : inPeriod) {
            if (!expenseIds.contains(t.getCategoryId())) continue;
            spentByCat.merge(t.getCategoryId(), t.getAmount(), BigDecimal::add);
            countByCat.merge(t.getCategoryId(), 1, Integer::sum);
            if (t.getAmount().signum() < 0) {
                received = received.add(t.getAmount().negate());
            } else if (t.getTag() != null) {
                byTag.merge(t.getTag(), t.getAmount(), BigDecimal::add);
            } else {
                untagged = untagged.add(t.getAmount());
            }
        }
        BigDecimal spent = spentByCat.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);

        List<CategorySpend> byCategory = new ArrayList<>();
        for (Category c : cats) {
            if (!c.getType().countsAsSpending()) continue;
            BigDecimal s = spentByCat.getOrDefault(c.getId(), BigDecimal.ZERO);
            if (s.signum() == 0 && c.getMonthlyLimit() == null) continue;
            byCategory.add(new CategorySpend(c.getId(), c.getName(), c.getEmoji(), c.getColor(), s,
                kind == Period.Kind.MONTH ? c.getMonthlyLimit() : null, countByCat.getOrDefault(c.getId(), 0)));
        }
        byCategory.sort(Comparator.comparing(CategorySpend::spent).reversed());

        // Budget, days left and "safe to spend per day" (month view only).
        LocalDate today = LocalDate.now(zone);
        int daysLeft = (int) Math.max(0, period.end().toEpochDay() - Math.max(today.toEpochDay(), period.start().toEpochDay()));
        BigDecimal budget = kind == Period.Kind.MONTH ? user.getMonthlyBudget() : null;
        BigDecimal left = budget != null ? budget.subtract(spent) : null;
        BigDecimal safePerDay = left != null && daysLeft > 0
            ? left.max(BigDecimal.ZERO).divide(BigDecimal.valueOf(daysLeft), 0, RoundingMode.DOWN)
            : null;

        // Previous period, same number of days in — so "vs last month" is a fair comparison.
        Period prev = period.previous(kind);
        long elapsed = Math.min(period.days(), Math.max(1, today.toEpochDay() - period.start().toEpochDay() + 1));
        LocalDate prevCut = prev.start().plusDays(Math.min(elapsed, prev.days()));
        BigDecimal prevSpent = transactions.findInRange(userId, at(prev.start(), zone), at(prevCut, zone), null).stream()
            .filter(t -> expenseIds.contains(t.getCategoryId()))
            .map(Transaction::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);

        // "Owe me": everything you paid for others minus what came back, all time.
        List<UUID> lendingIds = cats.stream().filter(c -> c.getType() == CategoryType.LENDING).map(Category::getId).toList();
        BigDecimal owed = lendingIds.isEmpty() ? null : transactions.findByCategories(userId, lendingIds).stream()
            .map(Transaction::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);

        return new Insights(kind, period.start(), period.end(), spent, received, budget, left, safePerDay, daysLeft,
            prevSpent, byCategory, byTag, untagged, owed);
    }

    private static Instant at(LocalDate d, ZoneId zone) {
        return d.atStartOfDay(zone).toInstant();
    }
}
