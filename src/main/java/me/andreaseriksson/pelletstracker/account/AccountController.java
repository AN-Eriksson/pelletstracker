package me.andreaseriksson.pelletstracker.account;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import me.andreaseriksson.pelletstracker.exception.ResourceNotFoundException;
import me.andreaseriksson.pelletstracker.user.AppUser;
import me.andreaseriksson.pelletstracker.user.AppUserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The user's own account. DELETE removes it with all its data and logs out; the body repeats the
 * username, so a stray request cannot delete an account.
 */
@RestController
@RequestMapping("/api/account")
public class AccountController {

    public record DeleteRequest(String username) {
    }

    private final AppUserRepository appUserRepository;
    private final AccountService accountService;

    public AccountController(AppUserRepository appUserRepository, AccountService accountService) {
        this.appUserRepository = appUserRepository;
        this.accountService = accountService;
    }

    @DeleteMapping("")
    ResponseEntity<Void> delete(@RequestBody DeleteRequest body,
                                Authentication authentication,
                                HttpServletRequest request) {
        String username = authentication.getName();
        if (body == null || body.username() == null || !body.username().trim().equals(username)) {
            return ResponseEntity.badRequest().build();
        }
        AppUser user = appUserRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));

        accountService.delete(user);

        SecurityContextHolder.clearContext();
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        return ResponseEntity.noContent().build();
    }
}
