package app.tracker.category;

/**
 * EXPENSE is normal spending. LENDING ("Owe me") is money you paid for others; it counts toward
 * spending net of what came back (lent 4,000, got 3,000 back = 1,000 spent), the same way Tappy
 * totals it. INVESTMENT is unused and never counts.
 */
public enum CategoryType {
    EXPENSE, LENDING, INVESTMENT;

    public boolean countsAsSpending() {
        return this != INVESTMENT;
    }
}
