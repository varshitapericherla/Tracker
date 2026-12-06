package app.tracker.importexport;

import java.math.RoundingMode;
import java.time.DateTimeException;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import app.tracker.category.Category;
import app.tracker.category.CategoryRepository;
import app.tracker.transaction.Transaction;
import app.tracker.transaction.TransactionRepository;
import app.tracker.user.UserRepository;

@Service
@Transactional(readOnly = true)
public class ExportService {

    static final String HEADER = "Date,Time,Category,Amount,Currency,Note";
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    private final TransactionRepository transactions;
    private final CategoryRepository categories;
    private final UserRepository users;

    public ExportService(TransactionRepository transactions, CategoryRepository categories, UserRepository users) {
        this.transactions = transactions;
        this.categories = categories;
        this.users = users;
    }

    /** Newest first, with a BOM so Excel reads emoji and ₹ correctly. */
    public String csv(UUID userId, String tz) {
        ZoneId zone;
        try {
            zone = ZoneId.of(tz);
        } catch (DateTimeException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown time zone " + tz);
        }
        String currency = users.findById(userId).map(u -> u.getCurrency().trim()).orElse("INR");
        Map<UUID, String> names = new HashMap<>();
        for (Category c : categories.findByUserId(userId)) names.put(c.getId(), c.getName());

        StringBuilder out = new StringBuilder("﻿").append(HEADER).append("\r\n");
        for (Transaction t : transactions.findAllForExport(userId)) {
            ZonedDateTime at = t.getOccurredAt().atZone(zone);
            out.append(at.toLocalDate()).append(',')
                .append(at.format(TIME)).append(',')
                .append(Csv.quote(names.getOrDefault(t.getCategoryId(), "Misc"))).append(',')
                .append(t.getAmount().setScale(2, RoundingMode.HALF_UP).toPlainString()).append(',')
                .append(currency).append(',')
                .append(Csv.quote(t.getNote()))
                .append("\r\n");
        }
        return out.toString();
    }
}
