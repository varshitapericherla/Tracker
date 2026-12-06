package app.tracker.transaction;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TransactionRepository extends JpaRepository<Transaction, UUID> {

    Optional<Transaction> findByIdAndUserId(UUID id, UUID userId);

    Optional<Transaction> findByUserIdAndClientId(UUID userId, UUID clientId);

    long countByUserIdAndCategoryId(UUID userId, UUID categoryId);

    @Query("""
        select t from Transaction t
        where t.userId = :userId
          and t.occurredAt >= :from and t.occurredAt < :to
          and (:categoryId is null or t.categoryId = :categoryId)
        order by t.occurredAt desc
        """)
    List<Transaction> findInRange(@Param("userId") UUID userId, @Param("from") Instant from,
                                  @Param("to") Instant to, @Param("categoryId") UUID categoryId);

    @Query("select t from Transaction t where t.userId = :userId and t.categoryId in :categoryIds")
    List<Transaction> findByCategories(@Param("userId") UUID userId, @Param("categoryIds") List<UUID> categoryIds);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Transaction t set t.categoryId = :to, t.updatedAt = CURRENT_TIMESTAMP where t.userId = :userId and t.categoryId = :from")
    int moveCategory(@Param("userId") UUID userId, @Param("from") UUID from, @Param("to") UUID to);

    @Query("select t from Transaction t where t.userId = :userId and t.id in :ids")
    List<Transaction> findMine(@Param("userId") UUID userId, @Param("ids") List<UUID> ids);

    @Query("select t from Transaction t where t.userId = :userId order by t.occurredAt desc")
    List<Transaction> findAllForExport(@Param("userId") UUID userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Transaction t where t.userId = :userId and t.importBatchId = :batchId")
    int deleteBatch(@Param("userId") UUID userId, @Param("batchId") UUID batchId);
}
