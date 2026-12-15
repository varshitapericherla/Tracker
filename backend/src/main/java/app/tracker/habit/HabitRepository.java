package app.tracker.habit;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface HabitRepository extends JpaRepository<Habit, UUID> {

    List<Habit> findByUserIdAndArchivedFalseOrderBySortOrderAscCreatedAtAsc(UUID userId);

    Optional<Habit> findByIdAndUserId(UUID id, UUID userId);

    /** Category merge: money habits that watched the old category now watch the new one. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Habit h set h.categoryId = :to where h.userId = :userId and h.categoryId = :from")
    int moveCategory(@Param("userId") UUID userId, @Param("from") UUID from, @Param("to") UUID to);
}
