package me.andreaseriksson.pelletstracker.pellet;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import me.andreaseriksson.pelletstracker.dto.ApiResponse;
import me.andreaseriksson.pelletstracker.exception.ResourceNotFoundException;
import me.andreaseriksson.pelletstracker.user.AppUser;
import me.andreaseriksson.pelletstracker.user.AppUserRepository;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * Imports the authenticated user's consumption from CSV in two steps: preview what would change, then
 * import. The frontend reads the file and sends its text as JSON, so the usual CSRF header works.
 */
@RestController
@RequestMapping("/api/pellets/import")
public class PelletImportController {

    /** About 1 MB of text: far more than 10 000 days, and far less than a mistaken upload of a photo */
    static final int MAX_CSV_CHARS = 1_000_000;

    public record CsvImportRequest(
            @NotNull(message = "csv must not be null")
            @Size(max = MAX_CSV_CHARS, message = "the file is too large")
            String csv) {
    }

    private final PelletImportService importService;
    private final AppUserRepository appUserRepository;

    public PelletImportController(PelletImportService importService, AppUserRepository appUserRepository) {
        this.importService = importService;
        this.appUserRepository = appUserRepository;
    }

    private AppUser getCurrentUser(Authentication authentication) {
        String username = authentication.getName();
        return appUserRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private static LocalDate today() {
        return LocalDate.now(PelletController.USER_ZONE);
    }

    /** What the import would change; saves nothing. Problems in the file come back in {@code errors} */
    @PostMapping("/preview")
    ApiResponse<ImportSummary> preview(@Valid @RequestBody CsvImportRequest request, Authentication authentication) {
        ImportSummary summary = importService.preview(getCurrentUser(authentication), request.csv(), today());
        return new ApiResponse<>("success", "Import preview", summary);
    }

    /** Saves the file's amounts; 400 with one detail per problem if the file has any */
    @PostMapping("")
    ApiResponse<ImportSummary> importCsv(@Valid @RequestBody CsvImportRequest request, Authentication authentication) {
        ImportSummary summary = importService.importCsv(getCurrentUser(authentication), request.csv(), today());
        return new ApiResponse<>("success", "Imported", summary);
    }
}
