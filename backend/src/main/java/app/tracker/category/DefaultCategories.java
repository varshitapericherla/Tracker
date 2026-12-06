package app.tracker.category;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Component;

/** The starter set every new account gets. All of them can be renamed, merged or deleted. */
@Component
public class DefaultCategories {

    private record Seed(String emoji, String name, String color, Tag tag) {}

    private static final List<Seed> SEEDS = List.of(
        new Seed("🍔", "Food", "#F5A3C7", Tag.WANT),
        new Seed("🛒", "Groceries", "#7FD9C4", Tag.NEED),
        new Seed("🚕", "Transport", "#D7F56B", Tag.NEED),
        new Seed("🚆", "Travel", "#8FB8FF", Tag.WANT),
        new Seed("🧾", "Bills", "#FFC27A", Tag.NEED),
        new Seed("🛍️", "Shopping", "#B9A8FF", Tag.WANT),
        new Seed("💊", "Health", "#7FD9C4", Tag.NEED),
        new Seed("🎉", "Fun", "#FF9C7A", Tag.WANT),
        new Seed("🧴", "Personal", "#F5A3C7", Tag.NEED),
        new Seed("🏠", "Rent", "#8FB8FF", Tag.NEED),
        new Seed("📦", "Misc", "#C4C9D2", null));

    private final CategoryRepository categories;

    public DefaultCategories(CategoryRepository categories) {
        this.categories = categories;
    }

    public void createFor(UUID userId) {
        for (int i = 0; i < SEEDS.size(); i++) {
            Seed s = SEEDS.get(i);
            Category c = new Category(userId, s.name(), s.emoji(), s.color(), CategoryType.EXPENSE, i);
            c.setDefaultTag(s.tag());
            categories.save(c);
        }
    }
}
