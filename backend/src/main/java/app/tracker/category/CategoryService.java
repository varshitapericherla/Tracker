package app.tracker.category;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import app.tracker.category.CategoryController.CategoryDto;
import app.tracker.category.CategoryController.CreateCategory;
import app.tracker.category.CategoryController.MergeResult;
import app.tracker.category.CategoryController.UpdateCategory;
import app.tracker.habit.HabitRepository;
import app.tracker.transaction.TransactionRepository;

@Service
@Transactional
public class CategoryService {

    private final CategoryRepository categories;
    private final TransactionRepository transactions;
    private final HabitRepository habits;

    public CategoryService(CategoryRepository categories, TransactionRepository transactions, HabitRepository habits) {
        this.habits = habits;
        this.categories = categories;
        this.transactions = transactions;
    }

    @Transactional(readOnly = true)
    public List<Category> list(UUID userId) {
        return categories.findByUserIdAndArchivedFalseOrderBySortOrderAscNameAsc(userId);
    }

    public Category get(UUID userId, UUID id) {
        return categories.findByIdAndUserId(id, userId)
            .filter(c -> !c.isArchived())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found"));
    }

    public Category create(UUID userId, CreateCategory req) {
        String name = req.name().trim();
        ensureNameFree(userId, name, null);
        int next = list(userId).stream().mapToInt(Category::getSortOrder).max().orElse(-1) + 1;
        CategoryType type = req.type() != null ? req.type() : guessType(name);
        Category c = new Category(userId, name, req.emoji().trim(), req.color().toUpperCase(), type, next);
        c.setMonthlyLimit(req.monthlyLimit());
        c.setDefaultTag(req.defaultTag());
        return categories.save(c);
    }

    public Category update(UUID userId, UUID id, UpdateCategory req) {
        Category c = get(userId, id);
        if (req.name() != null) {
            String name = req.name().trim();
            ensureNameFree(userId, name, id);
            c.setName(name);
        }
        if (req.emoji() != null) c.setEmoji(req.emoji().trim());
        if (req.color() != null) c.setColor(req.color().toUpperCase());
        if (req.monthlyLimit() != null) c.setMonthlyLimit(req.monthlyLimit());
        if (Boolean.TRUE.equals(req.clearLimit())) c.setMonthlyLimit(null);
        if (req.defaultTag() != null) c.setDefaultTag(req.defaultTag());
        if (Boolean.TRUE.equals(req.clearDefaultTag())) c.setDefaultTag(null);
        return c;
    }

    public void reorder(UUID userId, List<UUID> ids) {
        Map<UUID, Category> mine = list(userId).stream()
            .collect(Collectors.toMap(Category::getId, Function.identity()));
        for (int i = 0; i < ids.size(); i++) {
            Category c = mine.get(ids.get(i));
            if (c == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown category in order");
            c.setSortOrder(i);
        }
    }

    public MergeResult merge(UUID userId, UUID sourceId, UUID targetId) {
        if (sourceId.equals(targetId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pick a different category to merge into");
        }
        Category source = get(userId, sourceId);
        Category target = get(userId, targetId);
        int moved = transactions.moveCategory(userId, source.getId(), target.getId());
        habits.moveCategory(userId, source.getId(), target.getId());
        categories.delete(source);
        return new MergeResult(moved, CategoryDto.of(target));
    }

    public void delete(UUID userId, UUID id) {
        Category c = get(userId, id);
        long count = transactions.countByUserIdAndCategoryId(userId, id);
        if (count > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                c.getName() + " has " + count + " entries. Merge it into another category instead.");
        }
        categories.delete(c);
    }

    private void ensureNameFree(UUID userId, String name, UUID exceptId) {
        boolean taken = list(userId).stream()
            .anyMatch(c -> c.getName().equalsIgnoreCase(name) && !c.getId().equals(exceptId));
        if (taken) throw new ResponseStatusException(HttpStatus.CONFLICT, "You already have a category called " + name);
    }

    /** "Owe me" style names behave as lending: not counted as your spending. */
    private static CategoryType guessType(String name) {
        String n = name.toLowerCase();
        return n.equals("owe me") || n.equals("lent") || n.equals("lending") ? CategoryType.LENDING : CategoryType.EXPENSE;
    }
}
