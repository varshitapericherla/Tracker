package app.tracker.importexport;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import app.tracker.category.Category;
import app.tracker.category.CategoryService;
import app.tracker.importexport.ImportExportController.CsvCategory;
import app.tracker.importexport.ImportExportController.ImportRequest;
import app.tracker.importexport.ImportExportController.ImportResult;
import app.tracker.importexport.ImportExportController.Mapping;
import app.tracker.importexport.ImportExportController.Preview;
import app.tracker.transaction.Transaction;
import app.tracker.transaction.TransactionRepository;

/**
 * Imports Tappy-style CSVs: Date,Time,Category,Amount,Currency,Note.
 * Rows already in History (same minute, amount, category and note) are skipped,
 * so importing the same file twice is safe. Each import is a batch that can be undone.
 */
@Service
@Transactional
public class ImportService {

    static final int MAX_ROWS = 20_000;
    private static final int MAX_ERRORS_SHOWN = 10;
    private static final LocalTime DEFAULT_TIME = LocalTime.NOON;
    private static final DateTimeFormatter DAY_FIRST = DateTimeFormatter.ofPattern("d/M/uuuu");
    private static final DateTimeFormatter DAY_FIRST_DASH = DateTimeFormatter.ofPattern("d-M-uuuu");

    /** Other apps' names for our starter categories, used only to pre-fill the mapping. */
    private static final Map<String, List<String>> ALIASES = Map.of(
        "miscellaneous", List.of("misc"),
        "misc", List.of("miscellaneous"),
        "happiness", List.of("fun"),
        "entertainment", List.of("fun"),
        "medical", List.of("health"),
        "medicine", List.of("health"),
        "cab", List.of("transport"),
        "commute", List.of("transport"),
        "lent", List.of("owe me"),
        "monthly", List.of("subscriptions", "bills"));

    private static final Map<String, String> EMOJI_HINTS = Map.ofEntries(
        Map.entry("owe me", "🤝"), Map.entry("lent", "🤝"), Map.entry("monthly", "🔁"),
        Map.entry("subscriptions", "🔁"), Map.entry("happiness", "😊"), Map.entry("gifts", "🎁"),
        Map.entry("family", "👨‍👩‍👧"), Map.entry("learning", "📚"), Map.entry("education", "📚"),
        Map.entry("fuel", "⛽"), Map.entry("coffee", "☕"), Map.entry("pets", "🐾"),
        Map.entry("miscellaneous", "📦"), Map.entry("investments", "📈"), Map.entry("sip", "📈"));

    record Row(int line, LocalDate date, LocalTime time, String category, BigDecimal amount, String note) {}

    record Parsed(List<Row> rows, List<String> errors, int errorCount) {}

    private final CategoryService categories;
    private final TransactionRepository transactions;
    private final ImportBatchRepository batches;

    public ImportService(CategoryService categories, TransactionRepository transactions, ImportBatchRepository batches) {
        this.categories = categories;
        this.transactions = transactions;
        this.batches = batches;
    }

    @Transactional(readOnly = true)
    public Preview preview(UUID userId, String csv, String tz) {
        ZoneId zone = zone(tz);
        Parsed parsed = parse(csv);
        List<Category> mine = categories.list(userId);

        Map<String, CsvCategory> groups = new LinkedHashMap<>();
        Map<String, UUID> suggested = new HashMap<>();
        for (Row r : parsed.rows()) {
            String key = key(r.category());
            CsvCategory g = groups.get(key);
            if (g == null) {
                UUID match = suggest(r.category(), mine).map(Category::getId).orElse(null);
                if (match != null) suggested.put(key, match);
                g = new CsvCategory(r.category(), 0, BigDecimal.ZERO, match, emojiHint(r.category()));
            }
            groups.put(key, new CsvCategory(g.name(), g.rows() + 1, g.total().add(r.amount()),
                g.suggestedCategoryId(), g.suggestedEmoji()));
        }

        int duplicates = countDuplicates(userId, parsed.rows(), suggested, zone);
        LocalDate from = parsed.rows().stream().map(Row::date).min(LocalDate::compareTo).orElse(null);
        LocalDate to = parsed.rows().stream().map(Row::date).max(LocalDate::compareTo).orElse(null);
        return new Preview(parsed.rows().size(), from, to, duplicates,
            new ArrayList<>(groups.values()), parsed.errorCount(), parsed.errors());
    }

    public ImportResult importCsv(UUID userId, ImportRequest req) {
        ZoneId zone = zone(req.tz());
        Parsed parsed = parse(req.csv());
        if (parsed.rows().isEmpty()) throw bad("No entries found in this file");

        int before = categories.list(userId).size();
        Map<String, UUID> target = resolveMapping(userId, req.mapping());
        int created = categories.list(userId).size() - before;
        for (Row r : parsed.rows()) {
            if (!target.containsKey(key(r.category()))) {
                throw bad("Choose where \"" + r.category() + "\" entries should go");
            }
        }

        Map<String, Integer> existing = existingKeys(userId, parsed.rows(), zone);
        Map<UUID, Category> byId = new HashMap<>();
        categories.list(userId).forEach(c -> byId.put(c.getId(), c));

        ImportBatch batch = batches.save(new ImportBatch(userId, req.fileName().trim()));
        List<Transaction> toSave = new ArrayList<>();
        int skipped = 0;
        for (Row r : parsed.rows()) {
            UUID categoryId = target.get(key(r.category()));
            Instant at = r.date().atTime(r.time()).atZone(zone).toInstant();
            String k = dedupeKey(at, r.amount(), categoryId, r.note());
            int seen = existing.getOrDefault(k, 0);
            if (seen > 0) {
                existing.put(k, seen - 1);
                skipped++;
                continue;
            }
            Transaction t = new Transaction(userId, categoryId, r.amount(), at, null);
            t.setNote(r.note());
            // No tag: Need / Want is only what the person marks themselves.
            t.setSource(Transaction.Source.IMPORT);
            t.setImportBatchId(batch.getId());
            toSave.add(t);
        }

        if (toSave.isEmpty()) {
            batches.delete(batch);
            return new ImportResult(null, 0, skipped, created, parsed.errorCount());
        }
        transactions.saveAll(toSave);
        batch.setCounts(toSave.size(), skipped);
        return new ImportResult(batch.getId(), toSave.size(), skipped, created, parsed.errorCount());
    }

    @Transactional(readOnly = true)
    public List<ImportBatch> batches(UUID userId) {
        return batches.findByUserIdOrderByCreatedAtDesc(userId);
    }

    /** Undo: removes the batch and every entry it added. Categories it created stay. */
    public int undo(UUID userId, UUID batchId) {
        ImportBatch batch = batches.findByIdAndUserId(batchId, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Import not found"));
        int removed = transactions.deleteBatch(userId, batch.getId());
        batches.delete(batch);
        return removed;
    }

    // ---- mapping ----

    private Map<String, UUID> resolveMapping(UUID userId, List<Mapping> mapping) {
        Map<String, UUID> target = new HashMap<>();
        for (Mapping m : mapping) {
            UUID id;
            if (m.categoryId() != null) {
                id = categories.get(userId, m.categoryId()).getId();
            } else if (m.create() != null) {
                String name = m.create().name().trim();
                Optional<Category> same = categories.list(userId).stream()
                    .filter(c -> c.getName().equalsIgnoreCase(name)).findFirst();
                id = same.isPresent() ? same.get().getId() : categories.create(userId, m.create()).getId();
            } else {
                throw bad("Choose where \"" + m.csvName() + "\" entries should go");
            }
            target.put(key(m.csvName()), id);
        }
        return target;
    }

    private static Optional<Category> suggest(String csvName, List<Category> mine) {
        String n = key(csvName);
        Optional<Category> exact = mine.stream().filter(c -> key(c.getName()).equals(n)).findFirst();
        if (exact.isPresent()) return exact;
        for (String alias : ALIASES.getOrDefault(n, List.of())) {
            Optional<Category> hit = mine.stream().filter(c -> key(c.getName()).equals(alias)).findFirst();
            if (hit.isPresent()) return hit;
        }
        return Optional.empty();
    }

    private static String emojiHint(String name) {
        return EMOJI_HINTS.getOrDefault(key(name), "🏷️");
    }

    // ---- duplicates ----

    private int countDuplicates(UUID userId, List<Row> rows, Map<String, UUID> target, ZoneId zone) {
        if (target.isEmpty()) return 0;
        Map<String, Integer> existing = existingKeys(userId, rows, zone);
        int dups = 0;
        for (Row r : rows) {
            UUID categoryId = target.get(key(r.category()));
            if (categoryId == null) continue;
            String k = dedupeKey(r.date().atTime(r.time()).atZone(zone).toInstant(), r.amount(), categoryId, r.note());
            int seen = existing.getOrDefault(k, 0);
            if (seen > 0) {
                existing.put(k, seen - 1);
                dups++;
            }
        }
        return dups;
    }

    /** Counts of entries already in History within the file's date range, keyed like {@link #dedupeKey}. */
    private Map<String, Integer> existingKeys(UUID userId, List<Row> rows, ZoneId zone) {
        Map<String, Integer> keys = new HashMap<>();
        if (rows.isEmpty()) return keys;
        LocalDate min = rows.stream().map(Row::date).min(LocalDate::compareTo).orElseThrow();
        LocalDate max = rows.stream().map(Row::date).max(LocalDate::compareTo).orElseThrow();
        Instant from = min.minusDays(1).atStartOfDay(zone).toInstant();
        Instant to = max.plusDays(2).atStartOfDay(zone).toInstant();
        for (Transaction t : transactions.findInRange(userId, from, to, null)) {
            keys.merge(dedupeKey(t.getOccurredAt(), t.getAmount(), t.getCategoryId(), t.getNote()), 1, Integer::sum);
        }
        return keys;
    }

    private static String dedupeKey(Instant at, BigDecimal amount, UUID categoryId, String note) {
        return at.truncatedTo(ChronoUnit.MINUTES) + "|" + amount.setScale(2, RoundingMode.HALF_UP).toPlainString()
            + "|" + categoryId + "|" + (note == null ? "" : note.trim().toLowerCase(Locale.ROOT));
    }

    // ---- parsing ----

    Parsed parse(String csv) {
        List<Csv.Line> lines = Csv.parse(csv);
        if (lines.isEmpty()) throw bad("This file is empty");
        List<String> header = lines.getFirst().fields().stream().map(h -> h.trim().toLowerCase(Locale.ROOT)).toList();
        int date = column(header, "date", true);
        int time = column(header, "time", false);
        int category = column(header, "category", true);
        int amount = column(header, "amount", true);
        int note = column(header, "note", false);
        if (lines.size() - 1 > MAX_ROWS) throw bad("Files can have up to " + MAX_ROWS + " rows");

        List<Row> rows = new ArrayList<>();
        List<String> errors = new ArrayList<>();
        int errorCount = 0;
        for (Csv.Line line : lines.subList(1, lines.size())) {
            try {
                rows.add(row(line, date, time, category, amount, note));
            } catch (IllegalArgumentException e) {
                errorCount++;
                if (errors.size() < MAX_ERRORS_SHOWN) errors.add("Line " + line.number() + ": " + e.getMessage());
            }
        }
        return new Parsed(rows, errors, errorCount);
    }

    private static Row row(Csv.Line line, int date, int time, int category, int amount, int note) {
        List<String> f = line.fields();
        String cat = field(f, category).strip();
        if (cat.isEmpty()) throw new IllegalArgumentException("category is empty");
        if (cat.length() > 40) cat = cat.substring(0, 40).strip();
        String n = field(f, note).strip();
        if (n.length() > 500) n = n.substring(0, 500);
        return new Row(line.number(), date(field(f, date)), time(field(f, time)), cat, amount(field(f, amount)),
            n.isEmpty() ? null : n);
    }

    private static int column(List<String> header, String name, boolean required) {
        int i = header.indexOf(name);
        if (i < 0 && required) {
            throw bad("This doesn't look like a Tappy CSV: no \"" + capitalize(name) + "\" column. "
                + "Expected Date,Time,Category,Amount,Currency,Note");
        }
        return i;
    }

    private static String field(List<String> fields, int index) {
        return index >= 0 && index < fields.size() ? fields.get(index) : "";
    }

    private static LocalDate date(String raw) {
        String s = raw.strip();
        for (DateTimeFormatter f : List.of(DateTimeFormatter.ISO_LOCAL_DATE, DAY_FIRST, DAY_FIRST_DASH)) {
            try {
                return LocalDate.parse(s, f);
            } catch (DateTimeParseException ignored) {
                // try the next format
            }
        }
        throw new IllegalArgumentException("date \"" + s + "\" isn't like 2026-12-02");
    }

    private static LocalTime time(String raw) {
        String s = raw.strip();
        if (s.isEmpty()) return DEFAULT_TIME;
        try {
            return LocalTime.parse(s.length() == 4 ? "0" + s : s).truncatedTo(ChronoUnit.MINUTES);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("time \"" + s + "\" isn't like 09:30");
        }
    }

    private static BigDecimal amount(String raw) {
        String s = raw.replace(",", "").replace("₹", "").replace(" ", "").strip();
        BigDecimal value;
        try {
            value = new BigDecimal(s).setScale(2, RoundingMode.HALF_UP);
        } catch (NumberFormatException | ArithmeticException e) {
            throw new IllegalArgumentException("amount \"" + raw.strip() + "\" isn't a number");
        }
        if (value.signum() == 0) throw new IllegalArgumentException("amount is zero");
        if (value.abs().compareTo(new BigDecimal("999999999999")) > 0) throw new IllegalArgumentException("amount is too large");
        return value;
    }

    private static ZoneId zone(String tz) {
        try {
            return ZoneId.of(tz);
        } catch (DateTimeException e) {
            throw bad("Unknown time zone " + tz);
        }
    }

    private static String key(String name) {
        return name.strip().toLowerCase(Locale.ROOT);
    }

    private static String capitalize(String s) {
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
