package me.andreaseriksson.pelletstracker.stock;

import jakarta.validation.Valid;
import me.andreaseriksson.pelletstracker.dto.ApiResponse;
import me.andreaseriksson.pelletstracker.exception.ConflictException;
import me.andreaseriksson.pelletstracker.exception.ResourceNotFoundException;
import me.andreaseriksson.pelletstracker.user.AppUser;
import me.andreaseriksson.pelletstracker.user.AppUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * REST controller for stock levels: the stock as the user says it is on a date. Deliveries and
 * consumption are not touched; the frontend counts the balance from the latest level.
 */
@RestController
@RequestMapping("/api/stock-levels")
public class StockLevelController {

    private static final Logger logger = LoggerFactory.getLogger(StockLevelController.class);

    private final StockLevelRepository stockLevelRepository;
    private final AppUserRepository appUserRepository;

    public StockLevelController(StockLevelRepository stockLevelRepository, AppUserRepository appUserRepository) {
        this.stockLevelRepository = stockLevelRepository;
        this.appUserRepository = appUserRepository;
    }

    private AppUser getCurrentUser(Authentication authentication) {
        String username = authentication.getName();
        return appUserRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private StockLevel findOwnLevel(Long id, AppUser user) {
        return stockLevelRepository.findByIdAndUser(id, user)
                .orElseThrow(() -> new ResourceNotFoundException("Stock level not found with id " + id));
    }

    @GetMapping("")
    ApiResponse<List<StockLevel>> findAll(Authentication authentication) {
        AppUser currentUser = getCurrentUser(authentication);
        return new ApiResponse<>("success", "All stock levels", stockLevelRepository.findByUser(currentUser));
    }

    /**
     * Sets the stock on a date for the authenticated user; replaces the level already set on that date.
     */
    @ResponseStatus(HttpStatus.CREATED)
    @PostMapping("")
    ApiResponse<StockLevel> set(@Valid @RequestBody StockLevelDto dto, Authentication authentication) {
        AppUser currentUser = getCurrentUser(authentication);
        StockLevel level = stockLevelRepository.findByDateAndUser(dto.getDate(), currentUser)
                .orElseGet(() -> new StockLevel(dto.getDate(), dto.getAmountKg(), dto.cleanNote(), currentUser));
        level.setAmountKg(dto.getAmountKg());
        level.setNote(dto.cleanNote());

        StockLevel saved = stockLevelRepository.save(level);
        logger.info("LOGGER: Set stock level: {}", saved);
        return new ApiResponse<>("success", "Stock level set", saved);
    }

    /**
     * Updates a stock level of the authenticated user.
     *
     * @throws ConflictException if another level is already set on the new date
     */
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PutMapping("/{id}")
    void update(@Valid @RequestBody StockLevelDto dto, @PathVariable Long id, Authentication authentication) {
        AppUser currentUser = getCurrentUser(authentication);
        StockLevel existing = findOwnLevel(id, currentUser);
        stockLevelRepository.findByDateAndUser(dto.getDate(), currentUser)
                .filter(other -> !other.getId().equals(id))
                .ifPresent(other -> {
                    throw new ConflictException("A stock level is already set on " + dto.getDate());
                });
        existing.setDate(dto.getDate());
        existing.setAmountKg(dto.getAmountKg());
        existing.setNote(dto.cleanNote());
        stockLevelRepository.save(existing);
    }

    @ResponseStatus(HttpStatus.NO_CONTENT)
    @DeleteMapping("/{id}")
    void delete(@PathVariable Long id, Authentication authentication) {
        stockLevelRepository.delete(findOwnLevel(id, getCurrentUser(authentication)));
    }
}
