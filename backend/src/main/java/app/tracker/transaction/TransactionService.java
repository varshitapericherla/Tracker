package app.tracker.transaction;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import app.tracker.category.CategoryService;
import app.tracker.transaction.TransactionController.CreateTransaction;
import app.tracker.transaction.TransactionController.UpdateTransaction;

@Service
@Transactional
public class TransactionService {

    public record Created(Transaction transaction, boolean isNew) {}

    private static final Instant BEGINNING = Instant.parse("1970-01-01T00:00:00Z");
    private static final Instant FAR_FUTURE = Instant.parse("9999-01-01T00:00:00Z");

    private final TransactionRepository transactions;
    private final CategoryService categories;

    public TransactionService(TransactionRepository transactions, CategoryService categories) {
        this.transactions = transactions;
        this.categories = categories;
    }

    @Transactional(readOnly = true)
    public List<Transaction> list(UUID userId, Instant from, Instant to, UUID categoryId) {
        return transactions.findInRange(userId, from != null ? from : BEGINNING, to != null ? to : FAR_FUTURE, categoryId);
    }

    public Created create(UUID userId, CreateTransaction req) {
        if (req.clientId() != null) {
            var existing = transactions.findByUserIdAndClientId(userId, req.clientId());
            if (existing.isPresent()) return new Created(existing.get(), false);
        }
        requireNonZero(req.amount());
        categories.get(userId, req.categoryId()); // must be one of the user's categories
        Transaction t = new Transaction(userId, req.categoryId(), req.amount(),
            req.occurredAt() != null ? req.occurredAt() : Instant.now(), req.clientId());
        t.setNote(blankToNull(req.note()));
        t.setTag(req.tag());
        if (req.source() == Transaction.Source.AI) t.setSource(Transaction.Source.AI);
        return new Created(transactions.save(t), true);
    }

    public Transaction update(UUID userId, UUID id, UpdateTransaction req) {
        Transaction t = get(userId, id);
        if (req.categoryId() != null) {
            categories.get(userId, req.categoryId());
            t.setCategoryId(req.categoryId());
        }
        if (req.amount() != null) {
            requireNonZero(req.amount());
            t.setAmount(req.amount());
        }
        if (req.occurredAt() != null) t.setOccurredAt(req.occurredAt());
        if (req.note() != null) t.setNote(blankToNull(req.note()));
        if (req.tag() != null) t.setTag(req.tag());
        if (Boolean.TRUE.equals(req.clearTag())) t.setTag(null);
        t.touch();
        return t;
    }

    /** Moves the selected entries to another category. Returns how many moved. */
    public int move(UUID userId, List<UUID> ids, UUID categoryId) {
        categories.get(userId, categoryId);
        List<Transaction> mine = mineOrFail(userId, ids);
        mine.forEach(t -> { t.setCategoryId(categoryId); t.touch(); });
        return mine.size();
    }

    public int deleteMany(UUID userId, List<UUID> ids) {
        List<Transaction> mine = mineOrFail(userId, ids);
        transactions.deleteAll(mine);
        return mine.size();
    }

    private List<Transaction> mineOrFail(UUID userId, List<UUID> ids) {
        List<UUID> unique = ids.stream().distinct().toList();
        List<Transaction> mine = transactions.findMine(userId, unique);
        if (mine.size() != unique.size()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Some entries were not found");
        return mine;
    }

    public void delete(UUID userId, UUID id) {
        transactions.delete(get(userId, id));
    }

    @Transactional(readOnly = true)
    public Transaction get(UUID userId, UUID id) {
        return transactions.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Entry not found"));
    }

    private static void requireNonZero(BigDecimal amount) {
        if (amount.signum() == 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Amount can't be zero");
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
