package app.tracker.importexport;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** One CSV import. Deleting it removes all of its entries (undo). */
@Entity
@Table(name = "import_batches")
public class ImportBatch {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID userId;

    @Column(nullable = false)
    private String fileName;

    @Column(nullable = false)
    private int rowsImported;

    @Column(nullable = false)
    private int rowsSkipped;

    @Column(nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected ImportBatch() {}

    public ImportBatch(UUID userId, String fileName) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.fileName = fileName;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getFileName() { return fileName; }
    public int getRowsImported() { return rowsImported; }
    public int getRowsSkipped() { return rowsSkipped; }
    public Instant getCreatedAt() { return createdAt; }

    public void setCounts(int imported, int skipped) {
        this.rowsImported = imported;
        this.rowsSkipped = skipped;
    }
}
