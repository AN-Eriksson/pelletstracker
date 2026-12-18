package me.andreaseriksson.pelletstracker.stock;

import me.andreaseriksson.pelletstracker.user.AppUser;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/**
 * Repository for {@link StockLevel} entities, always scoped by the owning {@link AppUser}.
 */
@Repository
public interface StockLevelRepository extends JpaRepository<StockLevel, Long> {

    List<StockLevel> findByUser(AppUser user);

    Optional<StockLevel> findByIdAndUser(Long id, AppUser user);

    Optional<StockLevel> findByDateAndUser(LocalDate date, AppUser user);
}
