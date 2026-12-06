package app.tracker.category;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "categories")
public class Category {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String emoji;

    @Column(nullable = false, length = 7)
    private String color;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private CategoryType type = CategoryType.EXPENSE;

    @Column(precision = 14, scale = 2)
    private BigDecimal monthlyLimit;

    @Enumerated(EnumType.STRING)
    private Tag defaultTag;

    @Column(nullable = false)
    private int sortOrder;

    @Column(nullable = false)
    private boolean archived;

    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected Category() {}

    public Category(UUID userId, String name, String emoji, String color, CategoryType type, int sortOrder) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.name = name;
        this.emoji = emoji;
        this.color = color;
        this.type = type;
        this.sortOrder = sortOrder;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getEmoji() { return emoji; }
    public void setEmoji(String emoji) { this.emoji = emoji; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public CategoryType getType() { return type; }
    public void setType(CategoryType type) { this.type = type; }
    public BigDecimal getMonthlyLimit() { return monthlyLimit; }
    public void setMonthlyLimit(BigDecimal monthlyLimit) { this.monthlyLimit = monthlyLimit; }
    public Tag getDefaultTag() { return defaultTag; }
    public void setDefaultTag(Tag defaultTag) { this.defaultTag = defaultTag; }
    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
    public boolean isArchived() { return archived; }
    public void setArchived(boolean archived) { this.archived = archived; }
}
